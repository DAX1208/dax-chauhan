const axios = require('axios');
const { getCached, setCached } = require('../utils/cache');

async function getGithubStats(username) {
  if (!username) throw new Error('GitHub username is required');
  const cacheKey = `github_${username.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const headers = {
    'User-Agent': 'Portfolio-Stats-Fetcher'
  };

  if (process.env.GITHUB_TOKEN) {
    headers['Authorization'] = `token ${process.env.GITHUB_TOKEN}`;
  }

  try {
    const [userRes, reposRes] = await Promise.all([
      axios.get(`https://api.github.com/users/${encodeURIComponent(username)}`, { headers }),
      axios.get(`https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&sort=updated`, { headers })
    ]);

    const user = userRes.data;
    const repos = reposRes.data || [];

    let totalStars = 0;
    let totalForks = 0;
    const languageCounts = {};

    repos.forEach((repo) => {
      totalStars += repo.stargazers_count || 0;
      totalForks += repo.forks_count || 0;
      if (repo.language) {
        languageCounts[repo.language] = (languageCounts[repo.language] || 0) + 1;
      }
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
        description: r.description || 'Open-source software repository and active engineering project.',
        url: r.html_url,
        stars: r.stargazers_count || 0,
        forks: r.forks_count || 0,
        language: r.language || 'Code',
        updated_at: r.updated_at
      }));

    let contributions = null;
    let totalContributions = 0;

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
      } catch (gErr) {
        console.warn(`[GitHub] GraphQL contributions fetch error for ${username}:`, gErr.message);
      }
    }

    if (!contributions) {
      try {
        const contribRes = await axios.get(
          `https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(username)}?y=last`,
          { timeout: 6000 }
        );
        if (contribRes.data && contribRes.data.contributions) {
          contributions = contribRes.data.contributions;
          totalContributions = contribRes.data.total?.lastYear ?? contributions.reduce((s, d) => s + (d.count || 0), 0);
        }
      } catch (cErr) {
        console.warn(`[GitHub] Contributions fetch error for ${username}:`, cErr.message);
      }
    }

    const result = {
      platform: 'GitHub',
      username: user.login,
      name: user.name || user.login,
      avatarUrl: user.avatar_url,
      profileUrl: user.html_url,
      bio: user.bio,
      location: user.location,
      publicRepos: user.public_repos,
      followers: user.followers,
      following: user.following,
      totalStars,
      totalForks,
      topLanguages,
      featuredRepos,
      contributions,
      totalContributions
    };

    setCached(cacheKey, result, 300); // cache 5 min
    return result;
  } catch (error) {
    if (error.response && error.response.status === 404) {
      throw new Error(`GitHub user "${username}" not found`);
    }
    throw new Error(`Failed to fetch GitHub stats: ${error.message}`);
  }
}

module.exports = { getGithubStats };
