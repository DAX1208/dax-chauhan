// GET /api/github/[username]
const { getGithubStats, isValidUsername } = require('../_lib/services');

module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }
  const { username } = req.query || {};
  if (!isValidUsername(username)) {
    return res.status(400).json({ success: false, error: 'Invalid GitHub username.' });
  }
  try {
    const data = await getGithubStats(username);
    res.json({ success: true, data });
  } catch (err) {
    const notFound = err.message.includes('not found');
    res.status(notFound ? 404 : 502).json({
      success: false,
      error: notFound ? err.message : 'Unable to fetch GitHub stats right now.'
    });
  }
};
