// GET /api/stats/all
const { getGithubStats, getLeetCodeStats, getHackerRankStats, isValidUsername } = require('../_lib/services');

module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const pickHandle = (val, fallback) => {
    if (val === undefined) return fallback;
    if (typeof val !== 'string') return '';
    return val.trim();
  };

  const githubUser = pickHandle(req.query?.github, process.env.DEFAULT_GITHUB_USER || 'DAX1208');
  const leetcodeUser = pickHandle(req.query?.leetcode, process.env.DEFAULT_LEETCODE_USER || 'dax_1208');
  const hackerrankUser = pickHandle(req.query?.hackerrank, process.env.DEFAULT_HACKERRANK_USER || '24IT007');

  const promises = [];
  const platforms = [];

  if (githubUser && isValidUsername(githubUser)) {
    platforms.push('github');
    promises.push(getGithubStats(githubUser).catch(() => ({ error: 'Unable to fetch GitHub stats.' })));
  }
  if (leetcodeUser && isValidUsername(leetcodeUser)) {
    platforms.push('leetcode');
    promises.push(getLeetCodeStats(leetcodeUser).catch(() => ({ error: 'Unable to fetch LeetCode stats.' })));
  }
  if (hackerrankUser && isValidUsername(hackerrankUser)) {
    platforms.push('hackerrank');
    promises.push(getHackerRankStats(hackerrankUser).catch(() => ({ error: 'Unable to fetch HackerRank stats.' })));
  }

  const results = await Promise.all(promises);
  const data = {};
  platforms.forEach((p, i) => { data[p] = results[i]; });

  res.json({
    success: true,
    timestamp: new Date().toISOString(),
    handles: {
      github: isValidUsername(githubUser) ? githubUser : '',
      leetcode: isValidUsername(leetcodeUser) ? leetcodeUser : '',
      hackerrank: isValidUsername(hackerrankUser) ? hackerrankUser : ''
    },
    data
  });
};
