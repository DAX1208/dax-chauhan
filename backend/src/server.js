const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const dotenv = require('dotenv');

dotenv.config();

const { getGithubStats } = require('./services/github');
const { getLeetCodeStats } = require('./services/leetcode');
const { getHackerRankStats } = require('./services/hackerrank');
const { getCodeforcesStats } = require('./services/codeforces');

const app = express();
app.disable('x-powered-by');
const PORT = process.env.PORT || 5000;
const ADMIN_API_KEY = process.env.ADMIN_API_KEY || '';
const USERNAME_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9._-]{0,38})$/;
const isValidUsername = (u) => typeof u === 'string' && USERNAME_RE.test(u.trim());

// ─── CORS ────────────────────────────────────────────────────────────────────
const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:5000')
  .split(',')
  .map(o => o.trim());

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (e.g. same-origin static files, curl)
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`CORS: origin '${origin}' is not allowed`));
    }
  },
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type', 'x-admin-key']
}));

// ─── SECURITY HEADERS (Helmet) ────────────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      fontSrc: ["'self'", 'data:'],
      imgSrc: ["'self'", 'data:', 'https://avatars.githubusercontent.com', 'https://github.com', 'https://cdn.jsdelivr.net', 'https://leetcode.com', 'https://assets.leetcode.com'],
      connectSrc: ["'self'", 'https://api.github.com', 'https://github-contributions-api.jogruber.de', 'https://leetcode-api-faisalshohag.vercel.app'],
      frameAncestors: ["'none'"],
      frameSrc: ["'none'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"]
    }
  },
  crossOriginEmbedderPolicy: false // allow portfolio to load external images
}));

// ─── BODY PARSING ─────────────────────────────────────────────────────────────
app.use(express.json({ limit: '10kb' })); // prevent oversized payloads

// ─── RATE LIMITERS ───────────────────────────────────────────────────────────
// General API: 100 requests per 15 minutes
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many requests. Please try again in 15 minutes.' }
});

// Contact form: 5 submissions per 15 minutes per IP
const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many contact submissions. Please wait before trying again.' }
});

app.use('/api', generalLimiter);

// ─── STATIC FRONTEND ─────────────────────────────────────────────────────────
const frontendDir = path.join(__dirname, '../../frontend');
app.use(express.static(frontendDir));

// ─── INPUT SANITIZATION HELPER ───────────────────────────────────────────────
/**
 * Strip HTML tags and trim whitespace to prevent XSS injection into stored messages.
 */
function sanitize(str) {
  return String(str)
    .replace(/<[^>]*>/g, '')   // strip HTML/script tags
    .replace(/[&<>"'`]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;', '`': '&#x60;' }[c]))
    .trim();
}

// ─── ADMIN AUTH MIDDLEWARE ────────────────────────────────────────────────────
function requireAdminKey(req, res, next) {
  const providedKey = req.headers['x-admin-key'];
  if (!ADMIN_API_KEY) {
    return res.status(503).json({ success: false, error: 'Admin access is not configured on this server.' });
  }
  if (typeof providedKey !== 'string') {
    return res.status(401).json({ success: false, error: 'Unauthorized. Valid x-admin-key header required.' });
  }
  const a = Buffer.from(providedKey, 'utf8');
  const b = Buffer.from(ADMIN_API_KEY, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ success: false, error: 'Unauthorized. Valid x-admin-key header required.' });
  }
  next();
}

// ─── HEALTH CHECK ────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// ─── SINGLE PLATFORM ENDPOINTS ───────────────────────────────────────────────
app.get('/api/github/:username', async (req, res) => {
  if (!isValidUsername(req.params.username)) {
    return res.status(400).json({ success: false, error: 'Invalid GitHub username.' });
  }
  try {
    const data = await getGithubStats(req.params.username.trim());
    res.json({ success: true, data });
  } catch (err) {
    res.status(err.message.includes('not found') ? 404 : 500).json({
      success: false,
      error: err.message
    });
  }
});

app.get('/api/leetcode/:username', async (req, res) => {
  if (!isValidUsername(req.params.username)) {
    return res.status(400).json({ success: false, error: 'Invalid LeetCode username.' });
  }
  try {
    const data = await getLeetCodeStats(req.params.username.trim());
    res.json({ success: true, data });
  } catch (err) {
    res.status(err.message.includes('not found') ? 404 : 500).json({
      success: false,
      error: err.message
    });
  }
});

app.get('/api/hackerrank/:username', async (req, res) => {
  if (!isValidUsername(req.params.username)) {
    return res.status(400).json({ success: false, error: 'Invalid HackerRank username.' });
  }
  try {
    const data = await getHackerRankStats(req.params.username.trim());
    res.json({ success: true, data });
  } catch (err) {
    res.status(err.message.includes('not found') ? 404 : 500).json({
      success: false,
      error: err.message
    });
  }
});

app.get('/api/codeforces/:username', async (req, res) => {
  if (!isValidUsername(req.params.username)) {
    return res.status(400).json({ success: false, error: 'Invalid Codeforces handle.' });
  }
  try {
    const data = await getCodeforcesStats(req.params.username.trim());
    res.json({ success: true, data });
  } catch (err) {
    res.status(err.message.includes('not found') ? 404 : 500).json({
      success: false,
      error: err.message
    });
  }
});

// ─── UNIFIED AGGREGATOR ENDPOINT ─────────────────────────────────────────────
app.get('/api/stats/all', async (req, res) => {
  const pickHandle = (val, fallback) => {
    if (val === undefined) return fallback;
    if (typeof val !== 'string') return '';
    return val.trim();
  };
  const githubUser = pickHandle(req.query.github, process.env.DEFAULT_GITHUB_USER || 'DAX1208');
  const leetcodeUser = pickHandle(req.query.leetcode, process.env.DEFAULT_LEETCODE_USER || 'dax_1208');
  const hackerrankUser = pickHandle(req.query.hackerrank, process.env.DEFAULT_HACKERRANK_USER || '24IT007');
  const codeforcesUser = pickHandle(req.query.codeforces, process.env.DEFAULT_CODEFORCES_USER || '');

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
  if (codeforcesUser && isValidUsername(codeforcesUser)) {
    platforms.push('codeforces');
    promises.push(getCodeforcesStats(codeforcesUser).catch(() => ({ error: 'Unable to fetch Codeforces stats.' })));
  }

  const results = await Promise.all(promises);
  const data = {};

  platforms.forEach((platform, idx) => {
    data[platform] = results[idx];
  });

  res.json({
    success: true,
    timestamp: new Date().toISOString(),
    handles: {
      github: githubUser,
      leetcode: leetcodeUser,
      hackerrank: hackerrankUser,
      codeforces: codeforcesUser
    },
    data
  });
});

// ─── CONTACT FORM (rate-limited, sanitized) ──────────────────────────────────
app.post('/api/contact', contactLimiter, (req, res) => {
  try {
    const { name, email, message } = req.body;

    // Validate presence
    if (!name || !email || !message) {
      return res.status(400).json({ success: false, error: 'Name, email, and message are required.' });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(String(email).trim())) {
      return res.status(400).json({ success: false, error: 'Invalid email address.' });
    }

    // Enforce field length limits
    if (String(name).length > 100) return res.status(400).json({ success: false, error: 'Name is too long (max 100 chars).' });
    if (String(email).length > 254) return res.status(400).json({ success: false, error: 'Email is too long.' });
    if (String(message).length > 2000) return res.status(400).json({ success: false, error: 'Message is too long (max 2000 chars).' });

    // Sanitize all input fields
    const entry = {
      id: Date.now().toString(),
      timestamp: new Date().toISOString(),
      name: sanitize(name),
      email: sanitize(email),
      message: sanitize(message)
    };

    const dataDir = path.join(__dirname, '../data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    const messagesFile = path.join(dataDir, 'messages.json');
    let messages = [];
    if (fs.existsSync(messagesFile)) {
      try {
        messages = JSON.parse(fs.readFileSync(messagesFile, 'utf8'));
      } catch (e) {
        messages = [];
      }
    }

    messages.unshift(entry);
    fs.writeFileSync(messagesFile, JSON.stringify(messages, null, 2), 'utf8');

    console.log(`[Contact] New inquiry from ${entry.name} <${entry.email}>: "${entry.message.slice(0, 60)}..."`);
    res.json({ success: true, message: 'Message safely recorded.', data: entry });
  } catch (err) {
    console.error('[Contact Error]', err);
    res.status(500).json({ success: false, error: 'Internal server error saving message.' });
  }
});

// ─── VIEW MESSAGES (admin-protected) ─────────────────────────────────────────
app.get('/api/contact/messages', requireAdminKey, (req, res) => {
  const messagesFile = path.join(__dirname, '../data/messages.json');
  if (fs.existsSync(messagesFile)) {
    try {
      const messages = JSON.parse(fs.readFileSync(messagesFile, 'utf8'));
      return res.json(messages);
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to read messages file.' });
    }
  }
  res.json([]);
});

// ─── FALLBACK ROUTE ───────────────────────────────────────────────────────────
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  res.sendFile(path.join(frontendDir, 'index.html'));
});

// ─── GLOBAL ERROR HANDLER ────────────────────────────────────────────────────
app.use((err, req, res, _next) => {
  console.error('[Server Error]', err.message);
  res.status(500).json({ success: false, error: 'An unexpected error occurred.' });
});

// ─── START ───────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`[API Server] Running on http://localhost:${PORT}`);
  console.log(`[Frontend] Portfolio running on http://localhost:${PORT}`);
  console.log(`[Security] Helmet, CORS, and rate limiting active`);
  console.log(`[Endpoints] /api/health, /api/stats/all, /api/github/:username, /api/leetcode/:username, /api/hackerrank/:username, /api/codeforces/:username`);
});
