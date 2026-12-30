const axios = require('axios');
const { getCached, setCached } = require('../utils/cache');

async function getLeetCodeStats(username) {
  if (!username) throw new Error('LeetCode username is required');
  const cacheKey = `leetcode_${username.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const graphqlQuery = {
    query: `
      query getUserProfile($username: String!) {
        matchedUser(username: $username) {
          username
          submissionCalendar
          profile {
            realName
            userAvatar
            ranking
            reputation
          }
          submitStatsGlobal {
            acSubmissionNum {
              difficulty
              count
              submissions
            }
          }
          badges {
            id
            displayName
            icon
          }
        }
        userContestRanking(username: $username) {
          attendedContestsCount
          rating
          globalRanking
          totalParticipants
          topPercentage
        }
      }
    `,
    variables: { username }
  };

  try {
    const response = await axios.post('https://leetcode.com/graphql', graphqlQuery, {
      headers: {
        'Content-Type': 'application/json',
        'Referer': 'https://leetcode.com',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
      },
      timeout: 10000
    });

    const data = response.data?.data;
    if (!data || !data.matchedUser) {
      throw new Error(`LeetCode user "${username}" not found`);
    }

    const matchedUser = data.matchedUser;
    const acSubmissions = matchedUser.submitStatsGlobal?.acSubmissionNum || [];

    const getCount = (diff) => {
      const item = acSubmissions.find((s) => s.difficulty.toLowerCase() === diff.toLowerCase());
      return item ? item.count : 0;
    };


    const totalSolved = getCount('all');
    const easySolved = getCount('easy');
    const mediumSolved = getCount('medium');
    const hardSolved = getCount('hard');

    const contest = data.userContestRanking || {};

    let submissionCalendar = {};
    try {
      if (matchedUser.submissionCalendar) {
        submissionCalendar = JSON.parse(matchedUser.submissionCalendar);
      }
    } catch (_) { }

    // Map into daily contributions array matching GitHub format (last 366 days, pure UTC)
    const dailyCounts = new Map();
    Object.entries(submissionCalendar).forEach(([ts, rawCount]) => {
      const ms = Number(ts) * 1000;
      if (!Number.isFinite(ms)) return;
      const dateStr = new Date(ms).toISOString().split('T')[0];
      dailyCounts.set(dateStr, (dailyCounts.get(dateStr) || 0) + (Number(rawCount) || 0));
    });

    const now = new Date();
    const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const contributions = [];
    for (let i = 365; i >= 0; i--) {
      const dateStr = new Date(todayUtc - i * 86400000).toISOString().split('T')[0];
      const count = dailyCounts.get(dateStr) || 0;
      let level = 0;
      if (count > 0) {
        if (count >= 5) level = 4;
        else if (count >= 3) level = 3;
        else if (count >= 2) level = 2;
        else level = 1;
      }
      contributions.push({ date: dateStr, count, level });
    }

    const result = {
      platform: 'LeetCode',
      username: matchedUser.username,
      name: matchedUser.profile?.realName || matchedUser.username,
      avatarUrl: matchedUser.profile?.userAvatar,
      profileUrl: `https://leetcode.com/u/${matchedUser.username}/`,
      ranking: matchedUser.profile?.ranking || null,
      totalSolved,
      easySolved,
      mediumSolved,
      hardSolved,
      submissionCalendar,
      contributions,
      contest: {
        attended: contest.attendedContestsCount || 0,
        rating: contest.rating ? Math.round(contest.rating) : null,
        globalRanking: contest.globalRanking || null,
        topPercentage: contest.topPercentage ? `${contest.topPercentage.toFixed(2)}%` : null
      },
      badges: (matchedUser.badges || []).map((b) => ({
        name: b.displayName,
        icon: b.icon ? (b.icon.startsWith('http') ? b.icon : `https://leetcode.com${b.icon}`) : null
      }))
    };

    setCached(cacheKey, result, 300);
    return result;
  } catch (error) {
    if (error.message.includes('not found')) throw error;
    throw new Error(`Failed to fetch LeetCode stats: ${error.message}`);
  }
}

module.exports = { getLeetCodeStats };
