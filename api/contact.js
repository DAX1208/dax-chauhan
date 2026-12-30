// POST /api/contact
// Emails every contact submission to Dax via Resend (resend.com — free tier)
const { sanitize } = require('./_lib/services');

// Simple IP-based rate limit store (resets per cold start)
const ipHits = new Map();
const WINDOW_MS  = 15 * 60 * 1000; // 15 minutes
const MAX_HITS   = 5;

function checkRateLimit(ip) {
  const now = Date.now();
  if (ipHits.size > 1000) {
    for (const [k, v] of ipHits.entries()) {
      if (now > v.resetAt) ipHits.delete(k);
    }
  }
  const entry = ipHits.get(ip) || { count: 0, resetAt: now + WINDOW_MS };
  if (now > entry.resetAt) { entry.count = 0; entry.resetAt = now + WINDOW_MS; }
  entry.count += 1;
  ipHits.set(ip, entry);
  return entry.count <= MAX_HITS;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  // Only allow POST
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || 'unknown';
  if (!checkRateLimit(ip)) {
    return res.status(429).json({ success: false, error: 'Too many contact submissions. Please wait 15 minutes.' });
  }

  const { name, email, message } = req.body || {};

  // Validate presence and types
  if (typeof name !== 'string' || typeof email !== 'string' || typeof message !== 'string' ||
      !name.trim() || !email.trim() || !message.trim()) {
    return res.status(400).json({ success: false, error: 'Name, email, and message are required.' });
  }

  const rawEmail = email.trim();
  // Validate email strictly and reject CR/LF header injection
  if (/[\r\n]/.test(rawEmail) || !/^[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]+$/.test(rawEmail)) {
    return res.status(400).json({ success: false, error: 'Invalid email address.' });
  }

  // Length limits
  if (String(name).length > 100)    return res.status(400).json({ success: false, error: 'Name too long (max 100 chars).' });
  if (String(email).length > 254)   return res.status(400).json({ success: false, error: 'Email too long.' });
  if (String(message).length > 2000) return res.status(400).json({ success: false, error: 'Message too long (max 2000 chars).' });

  const cleanName    = sanitize(name);
  const cleanEmail   = sanitize(email);
  const cleanMessage = sanitize(message);

  // Send email via Resend
  const RESEND_API_KEY = process.env.RESEND_API_KEY;
  if (!RESEND_API_KEY) {
    console.warn(`[Contact] RESEND_API_KEY not configured | From: ${cleanName} <${cleanEmail}>`);
    return res.status(503).json({
      success: false,
      error: 'Email delivery service is not configured yet.'
    });
  }

  try {
    const { Resend } = require('resend');
    const resend = new Resend(RESEND_API_KEY);

    const { error } = await resend.emails.send({
      from: 'Portfolio Contact <onboarding@resend.dev>',
      to:   'dev312770@gmail.com',
      replyTo: rawEmail,
      subject: `Portfolio message from ${cleanName}`,
      html: `
        <h2>New Portfolio Contact</h2>
        <p><strong>Name:</strong> ${cleanName}</p>
        <p><strong>Email:</strong> <a href="mailto:${cleanEmail}">${cleanEmail}</a></p>
        <p><strong>Message:</strong></p>
        <blockquote style="border-left:3px solid #ccc;padding-left:12px;color:#333;">${cleanMessage.replace(/\n/g,'<br>')}</blockquote>
        <hr>
        <p style="color:#888;font-size:12px;">Sent from your portfolio at ${new Date().toISOString()}</p>
      `
    });

    if (error) {
      console.error('[Contact] Resend API error:', error.message || error);
      return res.status(502).json({
        success: false,
        error: 'Unable to deliver email right now. Please try Gmail or your mail app.'
      });
    }
  } catch (emailErr) {
    console.error('[Contact] Email send failed:', emailErr.message);
    return res.status(502).json({
      success: false,
      error: 'Unable to deliver email right now. Please try Gmail or your mail app.'
    });
  }

  return res.json({
    success: true,
    message: 'Message received! Dax will get back to you soon.'
  });
};
