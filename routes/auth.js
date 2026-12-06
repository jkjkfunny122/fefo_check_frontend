const express = require('express');
const { query } = require('../lib/database');
const { hashPassword, verifyPassword, needsRehash } = require('../lib/password');
const {
  getSessionSettings,
  createSession,
  deleteSession,
  setSessionCookie,
  clearSessionCookie,
  requireApiAuth,
  parseCookies,
  SESSION_COOKIE,
} = require('../lib/auth');

const router = express.Router();

const TRUE_VALUES = [true, 'true', 'on', '1', 1];

router.get('/config', (req, res) => {
  const { defaultSeconds, rememberSeconds } = getSessionSettings();
  res.json({
    defaultHours: defaultSeconds / 3600,
    rememberDays: rememberSeconds / 86400,
  });
});

router.post('/login', async (req, res, next) => {
  const { username, password } = req.body || {};
  const remember = TRUE_VALUES.includes(req.body?.remember);

  if (!username || !password) {
    return res.status(400).json({ error: 'Missing username or password' });
  }

  try {
    const [user] = await query(
      'SELECT id, username, display_name, role, password_hash, is_active FROM users WHERE username = ?',
      [username]
    );
    if (!user || !user.is_active || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    if (needsRehash(user.password_hash)) {
      await query('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword(password), user.id]);
    }

    const { token, maxAgeSeconds } = await createSession(user.id, { remember });
    setSessionCookie(res, token, maxAgeSeconds);
    res.json({
      user: { id: user.id, username: user.username, display_name: user.display_name, role: user.role },
      expiresInSeconds: maxAgeSeconds,
    });
  } catch (error) {
    next(error);
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    if (token) await deleteSession(token);
    clearSessionCookie(res);
    res.json({ message: 'Logged out' });
  } catch (error) {
    next(error);
  }
});

router.get('/me', requireApiAuth, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
