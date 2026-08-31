// GET /api/stats/all
const { getGithubStats, getLeetCodeStats, getHackerRankStats } = require('../_lib/services');

module.exports = async (req, res) => {
  const githubUser    = req.query.github     || process.env.DEFAULT_GITHUB_USER    || 'DAX1208';
  const leetcodeUser  = req.query.leetcode   || process.env.DEFAULT_LEETCODE_USER  || 'dax_1208';
  const hackerrankUser = req.query.hackerrank || process.env.DEFAULT_HACKERRANK_USER || '24IT007';

  const promises  = [];
  const platforms = [];

  if (githubUser)     { platforms.push('github');     promises.push(getGithubStats(githubUser).catch(err => ({ error: err.message }))); }
  if (leetcodeUser)   { platforms.push('leetcode');   promises.push(getLeetCodeStats(leetcodeUser).catch(err => ({ error: err.message }))); }
  if (hackerrankUser) { platforms.push('hackerrank'); promises.push(getHackerRankStats(hackerrankUser).catch(err => ({ error: err.message }))); }

  const results = await Promise.all(promises);
  const data = {};
  platforms.forEach((p, i) => { data[p] = results[i]; });

  res.json({
    success: true,
    timestamp: new Date().toISOString(),
    handles: { github: githubUser, leetcode: leetcodeUser, hackerrank: hackerrankUser },
    data
  });
};
