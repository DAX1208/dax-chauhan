const axios = require('axios');
const { getCached, setCached } = require('../utils/cache');

async function getCodeforcesStats(username) {
  if (!username) throw new Error('Codeforces handle is required');
  const cacheKey = `codeforces_${username.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  try {
    const response = await axios.get(`https://codeforces.com/api/user.info?handles=${encodeURIComponent(username)}`, {
      timeout: 8000
    });

    if (response.data.status !== 'OK' || !response.data.result || response.data.result.length === 0) {
      throw new Error(`Codeforces user "${username}" not found`);
    }

    const u = response.data.result[0];

    const result = {
      platform: 'Codeforces',
      username: u.handle,
      name: [u.firstName, u.lastName].filter(Boolean).join(' ') || u.handle,
      avatarUrl: u.titlePhoto || u.avatar,
      profileUrl: `https://codeforces.com/profile/${u.handle}`,
      rank: u.rank || 'unrated',
      maxRank: u.maxRank || 'unrated',
      rating: u.rating || 0,
      maxRating: u.maxRating || 0,
      contribution: u.contribution || 0,
      friendOfCount: u.friendOfCount || 0
    };

    setCached(cacheKey, result, 300);
    return result;
  } catch (error) {
    if (error.message.includes('not found')) throw error;
    throw new Error(`Failed to fetch Codeforces stats: ${error.message}`);
  }
}

module.exports = { getCodeforcesStats };
