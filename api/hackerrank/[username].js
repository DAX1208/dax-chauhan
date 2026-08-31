// GET /api/hackerrank/[username]
const { getHackerRankStats } = require('../_lib/services');

module.exports = async (req, res) => {
  const { username } = req.query;
  try {
    const data = await getHackerRankStats(username);
    res.json({ success: true, data });
  } catch (err) {
    res.status(err.message.includes('not found') ? 404 : 500).json({ success: false, error: err.message });
  }
};
