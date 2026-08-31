const axios = require('axios');

// Simple in-memory cache (per serverless invocation lifetime)
const _cache = new Map();

function getCached(key) {
  const entry = _cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expires) { _cache.delete(key); return null; }
  return entry.data;
}

function setCached(key, data, ttlSeconds = 300) {
  _cache.set(key, { data, expires: Date.now() + ttlSeconds * 1000 });
}

async function getGithubStats(username) {
  if (!username) throw new Error('GitHub username is required');
  const cacheKey = `github_${username.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const headers = { 'User-Agent': 'Portfolio-Stats-Fetcher' };
  if (process.env.GITHUB_TOKEN) {
    headers['Authorization'] = `token ${process.env.GITHUB_TOKEN}`;
  }

  const [userRes, reposRes] = await Promise.all([
    axios.get(`https://api.github.com/users/${encodeURIComponent(username)}`, { headers }),
    axios.get(`https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&sort=updated`, { headers })
  ]);

  const user = userRes.data;
  const repos = reposRes.data || [];

  let totalStars = 0, totalForks = 0;
  const languageCounts = {};
  repos.forEach((repo) => {
    totalStars += repo.stargazers_count || 0;
    totalForks += repo.forks_count || 0;
    if (repo.language) languageCounts[repo.language] = (languageCounts[repo.language] || 0) + 1;
  });

  const topLanguages = Object.entries(languageCounts)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const featuredRepos = repos
    .filter((r) => !r.fork)
    .sort((a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0))
    .slice(0, 6)
    .map((r) => ({
      name: r.name,
      description: r.description || 'Open-source software repository.',
      url: r.html_url,
      stars: r.stargazers_count || 0,
      forks: r.forks_count || 0,
      language: r.language || 'Code',
      updated_at: r.updated_at
    }));

  let contributions = null, totalContributions = 0;
  try {
    const contribRes = await axios.get(
      `https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(username)}?y=last`,
      { timeout: 6000 }
    );
    if (contribRes.data?.contributions) {
      contributions = contribRes.data.contributions;
      totalContributions = contribRes.data.total?.lastYear || 0;
    }
  } catch (_) {}

  const result = {
    platform: 'GitHub', username: user.login, name: user.name || user.login,
    avatarUrl: user.avatar_url, profileUrl: user.html_url, bio: user.bio,
    location: user.location, publicRepos: user.public_repos,
    followers: user.followers, following: user.following,
    totalStars, totalForks, topLanguages, featuredRepos, contributions, totalContributions
  };

  setCached(cacheKey, result, 300);
  return result;
}

async function getLeetCodeStats(username) {
  if (!username) throw new Error('LeetCode username is required');
  const cacheKey = `leetcode_${username.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const graphqlQuery = {
    query: `query getUserProfile($username: String!) {
      matchedUser(username: $username) {
        username submissionCalendar
        profile { realName userAvatar ranking }
        submitStatsGlobal { acSubmissionNum { difficulty count submissions } }
        badges { id displayName icon }
      }
      userContestRanking(username: $username) {
        attendedContestsCount rating globalRanking totalParticipants topPercentage
      }
    }`,
    variables: { username }
  };

  const response = await axios.post('https://leetcode.com/graphql', graphqlQuery, {
    headers: { 'Content-Type': 'application/json', 'Referer': 'https://leetcode.com', 'User-Agent': 'Mozilla/5.0' },
    timeout: 10000
  });

  const data = response.data?.data;
  if (!data || !data.matchedUser) throw new Error(`LeetCode user "${username}" not found`);

  const matchedUser = data.matchedUser;
  const acSubmissions = matchedUser.submitStatsGlobal?.acSubmissionNum || [];
  const getCount = (diff) => (acSubmissions.find((s) => s.difficulty.toLowerCase() === diff)?.count || 0);

  let submissionCalendar = {};
  try { if (matchedUser.submissionCalendar) submissionCalendar = JSON.parse(matchedUser.submissionCalendar); } catch (_) {}

  const today = new Date();
  const contributions = [];
  for (let i = 365; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split('T')[0];
    const utcMidnight = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 1000);
    const count = submissionCalendar[String(utcMidnight)] || 0;
    let level = 0;
    if (count >= 5) level = 4; else if (count >= 3) level = 3; else if (count >= 2) level = 2; else if (count > 0) level = 1;
    contributions.push({ date: dateStr, count, level });
  }

  const contest = data.userContestRanking || {};
  const result = {
    platform: 'LeetCode', username: matchedUser.username,
    name: matchedUser.profile?.realName || matchedUser.username,
    avatarUrl: matchedUser.profile?.userAvatar,
    profileUrl: `https://leetcode.com/u/${matchedUser.username}/`,
    ranking: matchedUser.profile?.ranking || null,
    totalSolved: getCount('all'), easySolved: getCount('easy'),
    mediumSolved: getCount('medium'), hardSolved: getCount('hard'),
    submissionCalendar, contributions,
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
}

async function getHackerRankStats(username) {
  if (!username) throw new Error('HackerRank username is required');
  const cacheKey = `hackerrank_${username.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' };
  const [profileRes, badgesRes] = await Promise.allSettled([
    axios.get(`https://www.hackerrank.com/rest/hackers/${encodeURIComponent(username)}/profile`, { headers, timeout: 8000 }),
    axios.get(`https://www.hackerrank.com/rest/hackers/${encodeURIComponent(username)}/badges`, { headers, timeout: 8000 })
  ]);

  const profileData = profileRes.status === 'fulfilled' ? profileRes.value.data?.model : null;
  const badgesData = badgesRes.status === 'fulfilled' ? badgesRes.value.data?.models || [] : [];

  if (!profileData && badgesData.length === 0) throw new Error(`HackerRank user "${username}" not found`);

  const badges = badgesData.map((b) => ({
    badgeName: b.badge_name, stars: b.stars || 0,
    currentPoints: b.current_points || 0, badgeType: b.badge_type, icon: b.icon || null
  }));

  const result = {
    platform: 'HackerRank', username: profileData?.username || username,
    name: profileData?.name || username, avatarUrl: profileData?.avatar || null,
    profileUrl: `https://www.hackerrank.com/profile/${username}`,
    country: profileData?.country || null, school: profileData?.school || null,
    totalBadges: badges.length, totalStars: badges.reduce((s, b) => s + b.stars, 0), badges
  };

  setCached(cacheKey, result, 300);
  return result;
}

function sanitize(str) {
  return String(str)
    .replace(/<[^>]*>/g, '')
    .replace(/[&<>"'`]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#x27;','`':'&#x60;'}[c]))
    .trim();
}

module.exports = { getGithubStats, getLeetCodeStats, getHackerRankStats, sanitize };
