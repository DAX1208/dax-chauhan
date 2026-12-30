const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const BASE_DIR = __dirname;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4'
};

const lcCache = new Map();

function buildLeetCodeContributions(submissionCalendar) {
  const dailyCounts = new Map();
  if (submissionCalendar && typeof submissionCalendar === 'object') {
    for (const [ts, rawCount] of Object.entries(submissionCalendar)) {
      const ms = Number(ts) * 1000;
      if (!Number.isFinite(ms)) continue;
      const dateStr = new Date(ms).toISOString().split('T')[0];
      dailyCounts.set(dateStr, (dailyCounts.get(dateStr) || 0) + (Number(rawCount) || 0));
    }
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

const USERNAME_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9._-]{0,38})$/;
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: https://cdn.jsdelivr.net https://avatars.githubusercontent.com https://github.com https://leetcode.com https://assets.leetcode.com; connect-src 'self' http://localhost:5000 https://api.github.com https://github-contributions-api.jogruber.de https://leetcode-api-faisalshohag.vercel.app; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'"
};
const BLOCKED_FILES = new Set(['server.js', 'package.json', 'package-lock.json']);
const contactHits = new Map();
const CONTACT_WINDOW_MS = 15 * 60 * 1000;
const CONTACT_MAX_HITS = 5;

function checkContactRateLimit(ip) {
  const now = Date.now();
  if (contactHits.size > 1000) {
    for (const [k, v] of contactHits.entries()) {
      if (now > v.resetAt) contactHits.delete(k);
    }
  }
  const entry = contactHits.get(ip) || { count: 0, resetAt: now + CONTACT_WINDOW_MS };
  if (now > entry.resetAt) { entry.count = 0; entry.resetAt = now + CONTACT_WINDOW_MS; }
  entry.count += 1;
  contactHits.set(ip, entry);
  return entry.count <= CONTACT_MAX_HITS;
}

async function handleLeetCodeApi(username, res) {
  const cleanUser = String(username || '').trim();
  if (!USERNAME_RE.test(cleanUser)) {
    res.writeHead(400, { ...SECURITY_HEADERS, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, error: 'Invalid LeetCode username.' }));
    return;
  }

  const key = cleanUser.toLowerCase();
  const cached = lcCache.get(key);
  if (cached && Date.now() < cached.expires) {
    res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, data: cached.data }));
    return;
  }

  try {
    const gqlRes = await fetch('https://leetcode.com/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Referer': 'https://leetcode.com',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
      },
      body: JSON.stringify({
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
        variables: { username: cleanUser }
      }),
      signal: AbortSignal.timeout(10000)
    });

    const json = await gqlRes.json();
    const matchedUser = json?.data?.matchedUser;
    if (!matchedUser) {
      res.writeHead(404, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(JSON.stringify({ success: false, error: `LeetCode user "${cleanUser}" not found` }));
      return;
    }

    const ac = matchedUser.submitStatsGlobal?.acSubmissionNum || [];
    const getCount = (diff) => ac.find((s) => s.difficulty.toLowerCase() === diff)?.count ?? 0;

    let submissionCalendar = {};
    try {
      if (matchedUser.submissionCalendar) submissionCalendar = JSON.parse(matchedUser.submissionCalendar);
    } catch (_) {}

    const contributions = buildLeetCodeContributions(submissionCalendar);
    const contest = json?.data?.userContestRanking || {};
    const data = {
      platform: 'LeetCode',
      username: matchedUser.username,
      name: matchedUser.profile?.realName || matchedUser.username,
      avatarUrl: matchedUser.profile?.userAvatar || null,
      profileUrl: `https://leetcode.com/u/${matchedUser.username}/`,
      ranking: matchedUser.profile?.ranking || null,
      totalSolved: getCount('all'),
      easySolved: getCount('easy'),
      mediumSolved: getCount('medium'),
      hardSolved: getCount('hard'),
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

    if (lcCache.size >= 200) {
      const oldestKey = lcCache.keys().next().value;
      if (oldestKey !== undefined) lcCache.delete(oldestKey);
    }
    lcCache.set(key, { data, expires: Date.now() + 300000 });
    res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, data }));
  } catch (_) {
    res.writeHead(502, { ...SECURITY_HEADERS, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, error: 'Unable to fetch LeetCode stats right now.' }));
  }
}

function sanitize(str) {
  return String(str)
    .replace(/<[^>]*>/g, '')
    .replace(/[&<>"'`]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;', '`': '&#x60;' }[c]))
    .trim();
}

function handleContactApi(req, res) {
  const sendJson = (status, body) => {
    res.writeHead(status, {
      ...SECURITY_HEADERS,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store'
    });
    res.end(JSON.stringify(body));
  };

  if (req.method === 'OPTIONS') {
    res.writeHead(204, SECURITY_HEADERS);
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    sendJson(405, { success: false, error: 'Method not allowed' });
    return;
  }

  const ip = req.socket?.remoteAddress || 'unknown';
  if (!checkContactRateLimit(ip)) {
    sendJson(429, { success: false, error: 'Too many contact submissions. Please wait 15 minutes.' });
    return;
  }

  let raw = '';
  let aborted = false;
  req.on('data', (chunk) => {
    raw += chunk;
    if (raw.length > 16384) {
      aborted = true;
      sendJson(413, { success: false, error: 'Payload too large.' });
      req.destroy();
    }
  });

  req.on('end', () => {
    if (aborted) return;
    try {
      const { name, email, message } = JSON.parse(raw || '{}');
      if (typeof name !== 'string' || typeof email !== 'string' || typeof message !== 'string' ||
          !name.trim() || !email.trim() || !message.trim()) {
        sendJson(400, { success: false, error: 'Name, email, and message are required.' });
        return;
      }
      const rawEmail = email.trim();
      if (/[\r\n]/.test(rawEmail) || !/^[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]+$/.test(rawEmail)) {
        sendJson(400, { success: false, error: 'Please enter a valid email address.' });
        return;
      }
      if (String(name).length > 100 || String(email).length > 254 || String(message).length > 2000) {
        sendJson(400, { success: false, error: 'One or more fields exceed the maximum allowed length.' });
        return;
      }

      const entry = {
        id: Date.now().toString(),
        timestamp: new Date().toISOString(),
        name: sanitize(name),
        email: sanitize(email),
        message: sanitize(message)
      };

      const dataDir = path.join(__dirname, '..', 'backend', 'data');
      fs.mkdirSync(dataDir, { recursive: true });
      const messagesFile = path.join(dataDir, 'messages.json');
      let messages = [];
      if (fs.existsSync(messagesFile)) {
        try { messages = JSON.parse(fs.readFileSync(messagesFile, 'utf8')); } catch (_) { messages = []; }
      }
      messages.unshift(entry);
      fs.writeFileSync(messagesFile, JSON.stringify(messages, null, 2), 'utf8');

      console.log(`[Contact] Saved message from ${entry.name} <${entry.email}>`);
      sendJson(200, {
        success: true,
        message: 'Message saved locally! You can also send it via Gmail or your Mail app below.',
        data: entry
      });
    } catch (_) {
      sendJson(400, { success: false, error: 'Invalid JSON payload.' });
    }
  });
}

const server = http.createServer((req, res) => {
  // Safely decode request URL (avoid crashes on malformed percent-encoding)
  let reqPath;
  try {
    reqPath = decodeURIComponent((req.url || '/').split('?')[0]);
  } catch (_) {
    res.writeHead(400, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain' });
    res.end('Bad Request');
    return;
  }

  if (reqPath === '/api/contact') {
    handleContactApi(req, res);
    return;
  }
  if (reqPath.startsWith('/api/leetcode/')) {
    if (req.method !== 'GET') {
      res.writeHead(405, { ...SECURITY_HEADERS, 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Method not allowed' }));
      return;
    }
    const username = reqPath.slice('/api/leetcode/'.length).replace(/\/+$/, '');
    handleLeetCodeApi(username, res);
    return;
  }
  if (reqPath === '/') reqPath = '/index.html';
  if (reqPath === '/resume') reqPath = '/resume.html';

  const resolvedBase = path.resolve(BASE_DIR);
  const filePath = path.resolve(resolvedBase, '.' + reqPath);

  if (filePath !== resolvedBase && !filePath.startsWith(resolvedBase + path.sep)) {
    res.writeHead(403, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain' });
    res.end('Forbidden');
    return;
  }

  // Block hidden dotfiles and server/manifest files from being served publicly
  const relSegments = path.relative(resolvedBase, filePath).split(path.sep);
  const baseName = path.basename(filePath).toLowerCase();
  if (relSegments.some((seg) => seg.startsWith('.')) || (relSegments.length === 1 && BLOCKED_FILES.has(baseName))) {
    res.writeHead(403, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain' });
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      const fallbackPath = path.join(BASE_DIR, 'index.html');
      fs.readFile(fallbackPath, (readErr, data) => {
        if (readErr) {
          res.writeHead(404, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain' });
          res.end('404 Not Found');
        } else {
          res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'text/html; charset=utf-8' });
          res.end(data);
        }
      });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': contentType
    });

    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  });
});

server.listen(PORT, () => {
  console.log(`[Frontend Dev Server] Running at http://localhost:${PORT}/`);
  console.log(`[Tip] Ensure backend is running at http://localhost:5000 for live developer metrics.`);
});
