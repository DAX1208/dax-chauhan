const axios = require('axios');

// Simple bounded in-memory cache (per serverless invocation lifetime)
const _cache = new Map();
const MAX_CACHE_ENTRIES = 200;
const USERNAME_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9._-]{0,38})$/;

function isValidUsername(username) {
  return typeof username === 'string' && USERNAME_RE.test(username.trim());
}

function getCached(key) {
  const entry = _cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expires) { _cache.delete(key); return null; }
  return entry.data;
}

function setCached(key, data, ttlSeconds = 300) {
  if (_cache.size >= MAX_CACHE_ENTRIES) {
    const now = Date.now();
    for (const [k, v] of _cache.entries()) {
      if (now > v.expires) _cache.delete(k);
    }
    if (_cache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = _cache.keys().next().value;
      if (oldestKey !== undefined) _cache.delete(oldestKey);
    }
  }
  _cache.set(key, { data, expires: Date.now() + ttlSeconds * 1000 });
}

async function getGithubStats(username) {
  if (!isValidUsername(username)) throw new Error('Invalid GitHub username');
  const cleanUser = username.trim();
  const cacheKey = `github_${cleanUser.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const headers = { 'User-Agent': 'Portfolio-Stats-Fetcher' };
  if (process.env.GITHUB_TOKEN) {
    headers['Authorization'] = `token ${process.env.GITHUB_TOKEN}`;
  }

  const [userRes, reposRes] = await Promise.all([
    axios.get(`https://api.github.com/users/${encodeURIComponent(cleanUser)}`, { headers, timeout: 8000 }),
    axios.get(`https://api.github.com/users/${encodeURIComponent(cleanUser)}/repos?per_page=100&sort=updated`, { headers, timeout: 8000 })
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

  // Use GitHub GraphQL when GITHUB_TOKEN is set so total & calendar match GitHub exactly (incl. private contributions)
  if (process.env.GITHUB_TOKEN) {
    try {
      const gqlRes = await axios.post(
        'https://api.github.com/graphql',
        {
          query: `query($login: String!) {
            user(login: $login) {
              contributionsCollection {
                contributionCalendar {
                  totalContributions
                  weeks {
                    contributionDays { date contributionCount contributionLevel }
                  }
                }
              }
            }
          }`,
          variables: { login: username }
        },
        {
          headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'User-Agent': 'Portfolio-Stats-Fetcher' },
          timeout: 8000
        }
      );
      const cal = gqlRes.data?.data?.user?.contributionsCollection?.contributionCalendar;
      if (cal?.weeks) {
        const levelMap = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
        contributions = cal.weeks.flatMap((w) =>
          w.contributionDays.map((d) => ({
            date: d.date,
            count: d.contributionCount,
            level: levelMap[d.contributionLevel] ?? 0
          }))
        );
        totalContributions = cal.totalContributions ?? 0;
      }
    } catch (_) {}
  }

  if (!contributions) {
    try {
      const contribRes = await axios.get(
        `https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(username)}?y=last`,
        { timeout: 6000 }
      );
      if (contribRes.data?.contributions) {
        contributions = contribRes.data.contributions;
        totalContributions = contribRes.data.total?.lastYear ?? contributions.reduce((s, d) => s + (d.count || 0), 0);
      }
    } catch (_) {}
  }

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
  if (!isValidUsername(username)) throw new Error('Invalid LeetCode username');
  const cleanUser = username.trim();
  const cacheKey = `leetcode_${cleanUser.toLowerCase()}`;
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
  if (!isValidUsername(username)) throw new Error('Invalid HackerRank username');
  const cleanUser = username.trim();
  const cacheKey = `hackerrank_${cleanUser.toLowerCase()}`;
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

module.exports = { getGithubStats, getLeetCodeStats, getHackerRankStats, sanitize, isValidUsername };
