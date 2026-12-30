/**
 * Live Developer Stats & Coding Metrics Integration
 * Custom layout:
 * 1. Dedicated GitHub Activity Grid (Big stat counters, Contribution Graph, Recent Repositories)
 * 2. Dedicated LeetCode & HackerRank Problem Solving Grid (Meters, domain badges, contest stats)
 */

(function () {
  const API_BASE = (
    window.location.protocol === 'file:' ||
    window.location.hostname === '' ||
    window.location.port === '3000' ||
    window.location.port === '3001'
  ) ? 'http://localhost:5000/api' : '/api';

  // Configurable handles with local storage persistence
  let handles = {
    github: localStorage.getItem('devstats_github') || 'DAX1208',
    leetcode: localStorage.getItem('devstats_leetcode') || 'dax_1208',
    hackerrank: localStorage.getItem('devstats_hackerrank') || '24IT007',
    codeforces: localStorage.getItem('devstats_codeforces') || ''
  };

  function formatNum(num) {
    if (num === null || num === undefined) return '—';
    return Number(num).toLocaleString();
  }

  async function fetchGithubDirect(username) {
    if (!username) return null;
    const [userRes, contribRes] = await Promise.allSettled([
      fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, { cache: 'no-store' }),
      fetch(`https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(username)}?y=last`, { cache: 'no-store' })
    ]);

    let user = null;
    if (userRes.status === 'fulfilled' && userRes.value.ok) {
      user = await userRes.value.json();
    }

    let contributions = null;
    let totalContributions = 0;
    if (contribRes.status === 'fulfilled' && contribRes.value.ok) {
      const cJson = await contribRes.value.json();
      if (cJson.contributions && cJson.contributions.length) {
        contributions = cJson.contributions;
        totalContributions = cJson.total?.lastYear ?? contributions.reduce((s, d) => s + (d.count || 0), 0);
      }
    }

    if (!user && !contributions) return null;

    return {
      username: user?.login || username,
      profileUrl: user?.html_url || `https://github.com/${encodeURIComponent(username)}`,
      publicRepos: user ? user.public_repos : null,
      followers: user ? user.followers : null,
      following: user ? user.following : null,
      contributions,
      totalContributions
    };
  }

  function buildLeetCodeContributions(submissionCalendar) {
    const dailyCounts = new Map();
    if (submissionCalendar && typeof submissionCalendar === 'object') {
      Object.entries(submissionCalendar).forEach(([ts, rawCount]) => {
        const ms = Number(ts) * 1000;
        if (!Number.isFinite(ms)) return;
        const dateStr = new Date(ms).toISOString().split('T')[0];
        dailyCounts.set(dateStr, (dailyCounts.get(dateStr) || 0) + (Number(rawCount) || 0));
      });
    }

    const now = new Date();
    const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const contributions = [];
    for (let i = 365; i >= 0; i--) {
      const dateStr = new Date(todayUtc - i * 86400000).toISOString().split('T')[0];
      const count = dailyCounts.get(dateStr) || 0;
      let level = 0;
      if (count >= 5) level = 4;
      else if (count >= 3) level = 3;
      else if (count >= 2) level = 2;
      else if (count > 0) level = 1;
      contributions.push({ date: dateStr, count, level });
    }
    return contributions;
  }

  async function fetchLeetCodeDirect(username) {
    if (!username) return null;

    // 1. Try same-origin /api/leetcode/:username (frontend/server.js locally or Vercel serverless in prod)
    if (window.location.protocol !== 'file:') {
      try {
        const res = await fetch(`/api/leetcode/${encodeURIComponent(username)}`, { cache: 'no-store' });
        if (res.ok) {
          const json = await res.json();
          if (json?.success && json.data && !json.data.error) return json.data;
        }
      } catch (err) {
        console.warn('[LiveStats] Same-origin LeetCode API error:', err.message);
      }
    }

    // 2. Public CORS-enabled fallback API if same-origin endpoint is unavailable
    try {
      const res = await fetch(`https://leetcode-api-faisalshohag.vercel.app/${encodeURIComponent(username)}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (json && typeof json.totalSolved === 'number') {
          let cal = json.submissionCalendar || {};
          if (typeof cal === 'string') {
            try { cal = JSON.parse(cal); } catch (_) { cal = {}; }
          }
          return {
            username,
            profileUrl: `https://leetcode.com/u/${encodeURIComponent(username)}/`,
            ranking: json.ranking || null,
            totalSolved: json.totalSolved,
            easySolved: json.easySolved ?? 0,
            mediumSolved: json.mediumSolved ?? 0,
            hardSolved: json.hardSolved ?? 0,
            submissionCalendar: cal,
            contributions: buildLeetCodeContributions(cal)
          };
        }
      }
    } catch (err) {
      console.warn('[LiveStats] Public LeetCode fallback API error:', err.message);
    }

    return null;
  }

  async function fetchLiveStats() {
    renderSummaryPills();

    try {
      const url = new URL(`${API_BASE}/stats/all`);
      if (handles.github) url.searchParams.set('github', handles.github);
      if (handles.leetcode) url.searchParams.set('leetcode', handles.leetcode);
      if (handles.hackerrank) url.searchParams.set('hackerrank', handles.hackerrank);
      if (handles.codeforces) url.searchParams.set('codeforces', handles.codeforces);

      const res = await fetch(url.toString(), { cache: 'no-store' });
      if (!res.ok) throw new Error('API server returned ' + res.status);
      const json = await res.json();
      const data = json.data || {};

      // Retry directly if backend returned a per-platform error
      const [directGh, directLc] = await Promise.all([
        (!data.github || data.github.error) ? fetchGithubDirect(handles.github) : null,
        (!data.leetcode || data.leetcode.error) ? fetchLeetCodeDirect(handles.leetcode) : null
      ]);
      if (directGh) data.github = directGh;
      if (directLc) data.leetcode = directLc;

      renderAll(data);
    } catch (err) {
      console.warn('[LiveStats] Backend offline, fetching live GitHub & LeetCode data directly:', err.message);
      const [directGh, directLc] = await Promise.all([
        fetchGithubDirect(handles.github),
        fetchLeetCodeDirect(handles.leetcode)
      ]);
      if (directGh) renderGitHub(directGh);
      else renderGitHubFallback();

      if (directLc) renderLeetCode(directLc);
      else renderLeetCodeFallback();
    }
  }

  function safeHref(url, fallback) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.href;
    } catch (_) {}
    return fallback;
  }

  function isValidHandle(val) {
    return !val || /^[a-zA-Z0-9](?:[a-zA-Z0-9._-]{0,38})$/.test(val);
  }

  function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  function renderSummaryPills() {
    const summaryEl = document.getElementById('devstatsSummary');
    if (summaryEl) {
      summaryEl.innerHTML = `
        <span class="devstats__handle-pill">GitHub: <strong>${escapeHtml(handles.github || 'none')}</strong></span>
        <span class="devstats__handle-pill">LeetCode: <strong>${escapeHtml(handles.leetcode || 'none')}</strong></span>
      `;
    }
  }

  function renderAll(data) {
    if (data.github && !data.github.error) renderGitHub(data.github);
    else renderGitHubFallback();

    if (data.leetcode && !data.leetcode.error) renderLeetCode(data.leetcode);
    else renderLeetCodeFallback();
  }

  function buildHeatmapSvg(contributions, unitSingular, unitPlural) {
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const parsed = contributions
      .filter((item) => item && item.date)
      .map((item) => {
        const dt = new Date(`${item.date}T00:00:00Z`);
        return { ...item, dt, ms: dt.getTime(), dow: dt.getUTCDay() };
      })
      .sort((a, b) => a.ms - b.ms);

    if (!parsed.length) return '';

    const first = parsed[0];
    const startDow = first.dow; // 0 = Sun ... 6 = Sat (matches GitHub rows)
    const DAY_MS = 86400000;

    let rectsSvg = '';
    let monthLabelsSvg = '';
    let maxCol = 0;
    const seenMonthKeys = new Set();

    for (let i = 0; i < parsed.length; i++) {
      const item = parsed[i];
      const dayDiff = Math.round((item.ms - first.ms) / DAY_MS);
      const offset = startDow + dayDiff;
      const col = Math.floor(offset / 7);
      const row = item.dow;
      if (col > maxCol) maxCol = col;

      const year = item.dt.getUTCFullYear();
      const mIdx = item.dt.getUTCMonth();
      const dayOfMonth = item.dt.getUTCDate();
      const monthKey = `${year}-${mIdx}`;

      // Place month label on the first column containing day 1 (or col 0 for the starting month if early in month)
      if (!seenMonthKeys.has(monthKey) && (dayOfMonth === 1 || (col === 0 && dayOfMonth <= 15))) {
        seenMonthKeys.add(monthKey);
        const xPos = col * 15 + 32;
        monthLabelsSvg += `<text x="${xPos}" y="11" class="devstats__heat-label">${monthNames[mIdx]}</text>`;
      }

      const x = col * 15 + 32;
      const y = row * 15 + 18;
      const count = item.count || 0;
      const level = Math.min(4, Math.max(0, item.level ?? (count > 0 ? 1 : 0)));
      const safeDate = escapeHtml(item.date);
      const countLabel = count === 1 ? `1 ${unitSingular}` : `${count} ${unitPlural}`;
      const tooltip = `${countLabel} on ${safeDate}`;

      rectsSvg += `<rect x="${x}" y="${y}" width="11" height="11" rx="2.5" class="devstats__heat-rect devstats__heat-rect--l${level}" data-date="${safeDate}" data-count="${count}"><title>${tooltip}</title></rect>`;
    }

    const viewWidth = (maxCol + 1) * 15 + 36;
    return `
      <svg viewBox="0 0 ${viewWidth} 128" class="devstats__heatmap-svg" xmlns="http://www.w3.org/2000/svg">
        <text x="0" y="42" class="devstats__heat-label">Mon</text>
        <text x="0" y="72" class="devstats__heat-label">Wed</text>
        <text x="0" y="102" class="devstats__heat-label">Fri</text>
        ${monthLabelsSvg}
        ${rectsSvg}
      </svg>
    `;
  }

  /* --------------------------------------------------------------------------
     1. GITHUB ACTIVITY SECTION
     -------------------------------------------------------------------------- */
  function renderGitHub(gh) {
    const publicReposEl = document.getElementById('ghPublicRepos');
    const followersEl = document.getElementById('ghFollowers');
    const followingEl = document.getElementById('ghFollowing');
    const handleLink = document.getElementById('ghHandleLink');
    const commitHistoryLink = document.getElementById('ghCommitHistoryLink');

    if (publicReposEl) publicReposEl.textContent = formatNum(gh.publicRepos ?? null);
    if (followersEl) followersEl.textContent = formatNum(gh.followers ?? null);
    if (followingEl) followingEl.textContent = formatNum(gh.following ?? null);

    const profileUrl = safeHref(gh.profileUrl, `https://github.com/${encodeURIComponent(handles.github)}`);
    if (handleLink) {
      handleLink.href = profileUrl;
      handleLink.innerHTML = `GitHub: <strong>@${escapeHtml(gh.username || handles.github)}</strong>`;
    }
    if (commitHistoryLink) {
      commitHistoryLink.href = profileUrl;
    }

    // Render Contribution Heatmap with real GitHub data
    renderContributionGraph(gh.username || handles.github, gh.contributions, gh.totalContributions);
  }

  async function renderContributionGraph(username, realContributions, totalContribs) {
    const container = document.getElementById('githubHeatmap');
    if (!container) return;

    let contributions = realContributions;
    let totalCount = totalContribs ?? 0;

    // Direct fetch fallback if not provided by backend
    if (!contributions || !contributions.length) {
      try {
        const res = await fetch(`https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(username)}?y=last`, { cache: 'no-store' });
        if (res.ok) {
          const json = await res.json();
          if (json.contributions && json.contributions.length) {
            contributions = json.contributions;
            totalCount = json.total?.lastYear ?? contributions.reduce((s, d) => s + (d.count || 0), 0);
          }
        }
      } catch (err) {
        console.warn('[LiveStats] Direct contributions API fetch fallback error:', err);
      }
    }

    if (!contributions || !contributions.length) {
      container.innerHTML = '<p style="color:#64748b;font-size:13px;padding:20px;">Contribution data unavailable right now. Click Refresh to retry.</p>';
      return;
    }

    if (!totalCount) {
      totalCount = contributions.reduce((s, d) => s + (d.count || 0), 0);
    }

    // Update title with total real contributions if element exists
    const cardTitle = document.querySelector('#stats .devstats__contrib-title');
    if (cardTitle) {
      const label = totalCount === 1 ? '1 contribution' : `${formatNum(totalCount)} contributions`;
      cardTitle.innerHTML = `Live Contribution Activity <span style="font-size:12px;font-family:var(--font-mono, monospace);color:#38bdf8;margin-left:8px;font-weight:400;">(${label} in the last year)</span>`;
    }

    container.innerHTML = buildHeatmapSvg(contributions, 'contribution', 'contributions');
  }



  /* --------------------------------------------------------------------------
     2. LEETCODE ACTIVITY SECTION
     -------------------------------------------------------------------------- */
  function renderLeetCode(lc) {
    const totalSolvedEl = document.getElementById('lcTotalSolved');
    const easySolvedEl = document.getElementById('lcEasySolved');
    const medHardSolvedEl = document.getElementById('lcMedHardSolved');
    const handleLink = document.getElementById('lcHandleLink');
    const profileLink = document.getElementById('lcProfileLink');

    const total = lc.totalSolved ?? null;
    const easy = lc.easySolved ?? null;
    const med = lc.mediumSolved ?? null;
    const hard = lc.hardSolved ?? null;
    const medHard = (med !== null || hard !== null) ? (med || 0) + (hard || 0) : null;

    if (totalSolvedEl) totalSolvedEl.textContent = formatNum(total);
    if (easySolvedEl) easySolvedEl.textContent = formatNum(easy);
    if (medHardSolvedEl) medHardSolvedEl.textContent = formatNum(medHard);

    const profileUrl = safeHref(lc.profileUrl, `https://leetcode.com/u/${encodeURIComponent(handles.leetcode)}/`);
    if (handleLink) {
      handleLink.href = profileUrl;
      handleLink.innerHTML = `LeetCode: <strong>@${escapeHtml(lc.username || handles.leetcode)}</strong>`;
    }
    if (profileLink) profileLink.href = profileUrl;

    // Render LeetCode Submission Heatmap
    renderLeetCodeHeatmap(lc.username || handles.leetcode, lc.contributions, total);
  }

  function renderLeetCodeHeatmap(username, contributions, totalSolved) {
    const container = document.getElementById('leetcodeHeatmap');
    if (!container) return;

    if (!contributions || !contributions.length) {
      container.innerHTML = '<p style="color:rgba(255,255,255,0.75);font-size:13px;padding:20px;">Live submission calendar unavailable right now. Click Refresh to retry.</p>';
      return;
    }

    const totalSubs = contributions.reduce((s, d) => s + (d.count || 0), 0);
    const cardTitle = document.getElementById('lcContribTitle');
    if (cardTitle) {
      const subLabel = totalSubs === 1 ? '1 submission' : `${formatNum(totalSubs)} submissions`;
      const solvedLabel = totalSolved !== null && totalSolved !== undefined ? ` · ${formatNum(totalSolved)} solved` : '';
      cardTitle.innerHTML = `Live Submission Activity <span style="font-size:12px;font-family:var(--font-mono, monospace);color:#38bdf8;margin-left:8px;font-weight:400;">(${subLabel} in the last year${solvedLabel})</span>`;
    }

    container.innerHTML = buildHeatmapSvg(contributions, 'submission', 'submissions');
  }

  function renderGitHubFallback() {
    renderGitHub({
      username: handles.github || 'DAX1208',
      publicRepos: null,
      followers: null,
      following: null,
      totalContributions: 0,
      contributions: null,
      featuredRepos: null
    });
  }

  function renderLeetCodeFallback() {
    renderLeetCode({
      username: handles.leetcode || 'dax_1208',
      totalSolved: null,
      easySolved: null,
      mediumSolved: null,
      hardSolved: null,
      contributions: null
    });
  }

  /* --------------------------------------------------------------------------
     MODAL CONTROLS & EVENT LISTENERS
     -------------------------------------------------------------------------- */
  function setupModal() {
    const openBtn = document.getElementById('devstatsOpenModal');
    const refreshBtn = document.getElementById('devstatsRefresh');
    const backdrop = document.getElementById('devstatsModalBackdrop');
    const saveBtn = document.getElementById('devstatsSave');
    const cancelBtn = document.getElementById('devstatsCancel');

    if (openBtn && backdrop) {
      openBtn.addEventListener('click', () => {
        const ghInput = document.getElementById('devstatsInputGithub');
        const lcInput = document.getElementById('devstatsInputLeetcode');
        const hrInput = document.getElementById('devstatsInputHackerrank');
        const cfInput = document.getElementById('devstatsInputCodeforces');

        if (ghInput) ghInput.value = handles.github;
        if (lcInput) lcInput.value = handles.leetcode;
        if (hrInput) hrInput.value = handles.hackerrank;
        if (cfInput) cfInput.value = handles.codeforces;

        backdrop.classList.add('is-open');
      });
    }

    if (cancelBtn && backdrop) {
      cancelBtn.addEventListener('click', () => {
        backdrop.classList.remove('is-open');
      });
    }

    if (backdrop) {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.classList.remove('is-open');
      });
    }

    if (saveBtn && backdrop) {
      saveBtn.addEventListener('click', () => {
        const ghInput = document.getElementById('devstatsInputGithub');
        const lcInput = document.getElementById('devstatsInputLeetcode');
        const hrInput = document.getElementById('devstatsInputHackerrank');
        const cfInput = document.getElementById('devstatsInputCodeforces');

        const nextGh = ghInput ? ghInput.value.trim() : handles.github;
        const nextLc = lcInput ? lcInput.value.trim() : handles.leetcode;
        const nextHr = hrInput ? hrInput.value.trim() : handles.hackerrank;
        const nextCf = cfInput ? cfInput.value.trim() : handles.codeforces;

        if (![nextGh, nextLc, nextHr, nextCf].every(isValidHandle)) {
          return;
        }

        handles.github = nextGh;
        handles.leetcode = nextLc;
        handles.hackerrank = nextHr;
        handles.codeforces = nextCf;

        localStorage.setItem('devstats_github', handles.github);
        localStorage.setItem('devstats_leetcode', handles.leetcode);
        localStorage.setItem('devstats_hackerrank', handles.hackerrank);
        localStorage.setItem('devstats_codeforces', handles.codeforces);

        backdrop.classList.remove('is-open');
        fetchLiveStats();
      });
    }

    if (refreshBtn) {
      refreshBtn.addEventListener('click', () => {
        refreshBtn.classList.add('is-spinning');
        fetchLiveStats().finally(() => {
          setTimeout(() => refreshBtn.classList.remove('is-spinning'), 600);
        });
      });
    }
  }

  // Boot on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      setupModal();
      fetchLiveStats();
    });
  } else {
    setupModal();
    fetchLiveStats();
  }
})();
