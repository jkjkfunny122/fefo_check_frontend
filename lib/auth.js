const crypto = require('crypto');
const db = require('./database');

const SESSION_COOKIE = 'fefo_session';
const SESSION_NAME = 'web-session';

function getSessionSettings() {
  return {
    defaultSeconds: (Number(process.env.SESSION_DEFAULT_HOURS) || 24) * 3600,
    rememberSeconds: (Number(process.env.SESSION_REMEMBER_DAYS) || 30) * 86400,
  };
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function parseCookies(header = '') {
  const cookies = {};
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    cookies[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return cookies;
}

function cookieOptions(maxAgeSeconds) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: process.env.COOKIE_SECURE === 'true',
    ...(maxAgeSeconds !== undefined && { maxAge: maxAgeSeconds * 1000 }),
  };
}

async function createSession(userId, { remember }) {
  const { defaultSeconds, rememberSeconds } = getSessionSettings();
  const maxAgeSeconds = remember ? rememberSeconds : defaultSeconds;
  const token = crypto.randomBytes(32).toString('base64url');

  await db.query(
    'DELETE FROM api_tokens WHERE user_id = ? AND name = ? AND expires_at <= NOW()',
    [userId, SESSION_NAME]
  );
  await db.query(
    `INSERT INTO api_tokens (user_id, token_hash, name, expires_at)
     VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL ? SECOND))`,
    [userId, hashToken(token), SESSION_NAME, maxAgeSeconds]
  );
  return { token, maxAgeSeconds };
}

async function findSession(token) {
  const [row] = await db.query(
    `SELECT t.id AS token_id, u.id, u.username, u.display_name, u.role
     FROM api_tokens t
     JOIN users u ON u.id = t.user_id
     WHERE t.token_hash = ? AND t.name = ? AND t.is_active = TRUE
       AND t.expires_at > NOW() AND u.is_active = TRUE`,
    [hashToken(token), SESSION_NAME]
  );
  if (!row) return null;

  await db.query('UPDATE api_tokens SET last_used_at = NOW() WHERE id = ?', [row.token_id]);
  return { id: row.id, username: row.username, display_name: row.display_name, role: row.role };
}

async function deleteSession(token) {
  await db.query('DELETE FROM api_tokens WHERE token_hash = ? AND name = ?', [hashToken(token), SESSION_NAME]);
}

function setSessionCookie(res, token, maxAgeSeconds) {
  res.cookie(SESSION_COOKIE, token, cookieOptions(maxAgeSeconds));
}

function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, cookieOptions());
}

async function loadUserFromRequest(req) {
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  return token ? findSession(token) : null;
}

async function requireApiAuth(req, res, next) {
  try {
    const user = await loadUserFromRequest(req);
    if (!user) return res.status(401).json({ error: 'Authentication required' });
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

async function requirePageAuth(req, res, next) {
  try {
    const user = await loadUserFromRequest(req);
    if (!user) return res.redirect(`/login.html?next=${encodeURIComponent(req.originalUrl)}`);
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator access required' });
  }
  next();
}

module.exports = {
  SESSION_COOKIE,
  getSessionSettings,
  createSession,
  findSession,
  deleteSession,
  setSessionCookie,
  clearSessionCookie,
  requireApiAuth,
  requirePageAuth,
  requireAdmin,
  parseCookies,
};
