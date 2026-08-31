const axios = require('axios');
const { getCached, setCached } = require('../utils/cache');

async function getHackerRankStats(username) {
  if (!username) throw new Error('HackerRank username is required');
  const cacheKey = `hackerrank_${username.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
  };

  try {
    const [profileRes, badgesRes] = await Promise.allSettled([
      axios.get(`https://www.hackerrank.com/rest/hackers/${encodeURIComponent(username)}/profile`, { headers, timeout: 8000 }),
      axios.get(`https://www.hackerrank.com/rest/hackers/${encodeURIComponent(username)}/badges`, { headers, timeout: 8000 })
    ]);

    const profileData = profileRes.status === 'fulfilled' ? profileRes.value.data?.model : null;
    const badgesData = badgesRes.status === 'fulfilled' ? badgesRes.value.data?.models || [] : [];

    if (!profileData && badgesData.length === 0) {
      throw new Error(`HackerRank user "${username}" not found or profile is private`);
    }

    const badges = badgesData.map((b) => ({
      badgeName: b.badge_name,
      stars: b.stars || 0,
      currentPoints: b.current_points || 0,
      badgeType: b.badge_type,
      icon: b.icon || null
    }));

    const totalStars = badges.reduce((sum, b) => sum + (b.stars || 0), 0);

    const result = {
      platform: 'HackerRank',
      username: profileData?.username || username,
      name: profileData?.name || username,
      avatarUrl: profileData?.avatar || null,
      profileUrl: `https://www.hackerrank.com/profile/${username}`,
      country: profileData?.country || null,
      school: profileData?.school || null,
      totalBadges: badges.length,
      totalStars,
      badges
    };

    setCached(cacheKey, result, 300);
    return result;
  } catch (error) {
    if (error.message.includes('not found')) throw error;
    throw new Error(`Failed to fetch HackerRank stats: ${error.message}`);
  }
}

module.exports = { getHackerRankStats };
