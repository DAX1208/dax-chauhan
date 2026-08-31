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
      renderAll(json.data);
    } catch (err) {
      console.error('[LiveStats] Backend offline or fetch error, showing cached/preview metrics. Error details:', err);
      renderFallback();
    }
  }

  function renderSummaryPills() {
    const summaryEl = document.getElementById('devstatsSummary');
    if (summaryEl) {
      summaryEl.innerHTML = `
        <span class="devstats__handle-pill">GitHub: <strong>${handles.github || 'none'}</strong></span>
        <span class="devstats__handle-pill">LeetCode: <strong>${handles.leetcode || 'none'}</strong></span>
      `;
    }
  }

  function renderAll(data) {
    if (data.github) renderGitHub(data.github);
    if (data.leetcode) renderLeetCode(data.leetcode);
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

    if (publicReposEl) publicReposEl.textContent = formatNum(gh.publicRepos || 16);
    if (followersEl) followersEl.textContent = formatNum(gh.followers || 1);
    if (followingEl) followingEl.textContent = formatNum(gh.following || 1);

    const profileUrl = gh.profileUrl || `https://github.com/${handles.github}`;
    if (handleLink) {
      handleLink.href = profileUrl;
      handleLink.innerHTML = `GitHub: <strong>@${gh.username || handles.github}</strong>`;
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
    let totalCount = totalContribs || 0;

    // Direct fetch fallback if not provided by backend
    if (!contributions || !contributions.length) {
      try {
        const res = await fetch(`https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(username)}?y=last`);
        if (res.ok) {
          const json = await res.json();
          if (json.contributions && json.contributions.length) {
            contributions = json.contributions;
            totalCount = json.total?.lastYear || totalCount;
          }
        }
      } catch (err) {
        console.warn('[LiveStats] Direct contributions API fetch fallback error:', err);
      }
    }

    if (!contributions || !contributions.length) {
      container.innerHTML = '<p style="color:#64748b;font-size:13px;padding:20px;">Contribution data currently loading...</p>';
      return;
    }

    // Update title with total real contributions if element exists
    const cardTitle = document.querySelector('.devstats__contrib-title');
    if (cardTitle && totalCount > 0) {
      cardTitle.innerHTML = `Live Contribution Activity <span style="font-size:12px;font-family:var(--font-mono, monospace);color:#38bdf8;margin-left:8px;font-weight:400;">(${totalCount} contributions in the last year)</span>`;
    }

    // Month abbreviations
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const totalDays = contributions.length;

    // Track columns and build rects
    let rectsSvg = '';
    const seenMonths = new Set();
    let monthLabelsSvg = '';

    for (let i = 0; i < totalDays; i++) {
      const item = contributions[i];
      const col = Math.floor(i / 7);
      const row = i % 7;

      if (col > 52) break;

      // Month label placement at the first week of each month
      const mIdx = parseInt(item.date.substring(5, 7), 10) - 1;
      if (!seenMonths.has(mIdx) && col <= 50) {
        seenMonths.add(mIdx);
        const xPos = col * 15 + 32;
        monthLabelsSvg += `<text x="${xPos}" y="11" class="devstats__heat-label">${monthNames[mIdx]}</text>`;
      }

      const x = col * 15 + 32;
      const y = row * 15 + 18;
      const level = Math.min(4, Math.max(0, item.level || (item.count > 0 ? 1 : 0)));
      const count = item.count || 0;
      const countLabel = count === 1 ? '1 contribution' : `${count} contributions`;
      const tooltip = `${countLabel} on ${item.date}`;

      rectsSvg += `<rect x="${x}" y="${y}" width="11" height="11" rx="2.5" class="devstats__heat-rect devstats__heat-rect--l${level}" data-date="${item.date}" data-count="${count}"><title>${tooltip}</title></rect>`;
    }

    container.innerHTML = `
      <svg viewBox="0 0 832 128" class="devstats__heatmap-svg" xmlns="http://www.w3.org/2000/svg">
        <!-- Day labels on left -->
        <text x="0" y="37" class="devstats__heat-label">Mon</text>
        <text x="0" y="67" class="devstats__heat-label">Wed</text>
        <text x="0" y="97" class="devstats__heat-label">Fri</text>

        <!-- Month labels on top -->
        ${monthLabelsSvg}

        <!-- Real contribution rects -->
        ${rectsSvg}
      </svg>
    `;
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

    const total = lc.totalSolved || 40;
    const easy = lc.easySolved || 22;
    const med = lc.mediumSolved || 15;
    const hard = lc.hardSolved || 3;
    const medHard = med + hard;

    if (totalSolvedEl) totalSolvedEl.textContent = formatNum(total);
    if (easySolvedEl) easySolvedEl.textContent = formatNum(easy);
    if (medHardSolvedEl) medHardSolvedEl.textContent = formatNum(medHard);

    const profileUrl = lc.profileUrl || `https://leetcode.com/u/${handles.leetcode}/`;
    if (handleLink) {
      handleLink.href = profileUrl;
      handleLink.innerHTML = `LeetCode: <strong>@${lc.username || handles.leetcode}</strong>`;
    }
    if (profileLink) profileLink.href = profileUrl;

    // Render LeetCode Submission Heatmap
    renderLeetCodeHeatmap(lc.username || handles.leetcode, lc.contributions, total);
  }

  function renderLeetCodeHeatmap(username, contributions, totalSolved) {
    const container = document.getElementById('leetcodeHeatmap');
    if (!container) return;

    if (!contributions || !contributions.length) {
      container.innerHTML = '<p style="color:#64748b;font-size:13px;padding:20px;">LeetCode submission data currently loading...</p>';
      return;
    }

    const cardTitle = document.getElementById('lcContribTitle');
    if (cardTitle) {
      cardTitle.innerHTML = `Live Submission Activity <span style="font-size:12px;font-family:var(--font-mono, monospace);color:#38bdf8;margin-left:8px;font-weight:400;">(${totalSolved || 40} problems solved)</span>`;
    }

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const totalDays = contributions.length;

    let rectsSvg = '';
    const seenMonths = new Set();
    let monthLabelsSvg = '';

    for (let i = 0; i < totalDays; i++) {
      const item = contributions[i];
      const col = Math.floor(i / 7);
      const row = i % 7;

      if (col > 52) break;

      const mIdx = parseInt(item.date.substring(5, 7), 10) - 1;
      if (!seenMonths.has(mIdx) && col <= 50) {
        seenMonths.add(mIdx);
        const xPos = col * 15 + 32;
        monthLabelsSvg += `<text x="${xPos}" y="11" class="devstats__heat-label">${monthNames[mIdx]}</text>`;
      }

      const x = col * 15 + 32;
      const y = row * 15 + 18;
      const level = Math.min(4, Math.max(0, item.level || (item.count > 0 ? 1 : 0)));
      const count = item.count || 0;
      const countLabel = count === 1 ? '1 submission' : `${count} submissions`;
      const tooltip = `${countLabel} on ${item.date}`;

      rectsSvg += `<rect x="${x}" y="${y}" width="11" height="11" rx="2.5" class="devstats__heat-rect devstats__heat-rect--l${level}" data-date="${item.date}" data-count="${count}"><title>${tooltip}</title></rect>`;
    }

    container.innerHTML = `
      <svg viewBox="0 0 832 128" class="devstats__heatmap-svg" xmlns="http://www.w3.org/2000/svg">
        <text x="0" y="37" class="devstats__heat-label">Mon</text>
        <text x="0" y="67" class="devstats__heat-label">Wed</text>
        <text x="0" y="97" class="devstats__heat-label">Fri</text>
        ${monthLabelsSvg}
        ${rectsSvg}
      </svg>
    `;
  }



  function generateMockContributions() {
    const today = new Date();
    const contributions = [];
    for (let i = 365; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const count = Math.random() > 0.85 ? Math.floor(Math.random() * 4) + 1 : 0;
      let level = 0;
      if (count > 0) {
        if (count >= 4) level = 4;
        else if (count >= 3) level = 3;
        else if (count >= 2) level = 2;
        else level = 1;
      }
      contributions.push({ date: dateStr, count, level });
    }
    return contributions;
  }

  function renderFallback() {
    const mockContributions = generateMockContributions();

    renderGitHub({
      username: handles.github || 'DAX1208',
      publicRepos: 16,
      followers: 1,
      following: 1,
      totalContributions: 142,
      contributions: mockContributions,
      featuredRepos: null
    });

    renderLeetCode({
      username: handles.leetcode || 'dax_1208',
      totalSolved: 40,
      easySolved: 22,
      mediumSolved: 15,
      hardSolved: 3,
      ranking: 3184822,
      contributions: mockContributions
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

        handles.github = (ghInput?.value || '').trim();
        handles.leetcode = (lcInput?.value || '').trim();
        handles.hackerrank = (hrInput?.value || '').trim();
        handles.codeforces = (cfInput?.value || '').trim();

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
