const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const express = require('express');

const database = require('../lib/database');

let queryImpl = async () => [];
database.query = (sql, params) => queryImpl(sql, params);

const { hashPassword, verifyPassword, needsRehash } = require('../lib/password');
const { requireApiAuth, requirePageAuth, requireAdmin } = require('../lib/auth');
const authRouter = require('../routes/auth');

const sha256 = value => crypto.createHash('sha256').update(value).digest('hex');

function listen(app) {
  return new Promise(resolve => {
    const server = app.listen(0, () => resolve(server));
  });
}

function urlOf(server, pathname) {
  return `http://127.0.0.1:${server.address().port}${pathname}`;
}

test('passwords use salted scrypt and legacy SHA-256 rows still verify', () => {
  const hash = hashPassword('secret');
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(verifyPassword('secret', hash), true);
  assert.equal(verifyPassword('wrong', hash), false);
  assert.equal(needsRehash(hash), false);

  const legacy = sha256('secret');
  assert.equal(verifyPassword('secret', legacy), true);
  assert.equal(needsRehash(legacy), true);
});

test('login sets a 1 day cookie unless remember is checked', async () => {
  process.env.SESSION_DEFAULT_HOURS = '24';
  process.env.SESSION_REMEMBER_DAYS = '30';
  queryImpl = async sql => {
    if (sql.includes('FROM users WHERE username')) {
      return [{ id: 1, username: 'admin', display_name: 'Admin', role: 'admin', password_hash: hashPassword('pw'), is_active: 1 }];
    }
    return [];
  };
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRouter);
  const server = await listen(app);

  try {
    const login = async remember => {
      const res = await fetch(urlOf(server, '/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'pw', remember }),
      });
      assert.equal(res.status, 200);
      return res.headers.get('set-cookie');
    };

    const shortCookie = await login(false);
    assert.match(shortCookie, /fefo_session=/);
    assert.match(shortCookie, /Max-Age=86400/);
    assert.match(shortCookie, /HttpOnly/);

    const longCookie = await login(true);
    assert.match(longCookie, /Max-Age=2592000/);
  } finally {
    server.close();
  }
});

test('API guard rejects missing sessions and accepts a valid session token', async () => {
  queryImpl = async (sql, params) => {
    if (sql.includes('FROM api_tokens t')) {
      return params[0] === sha256('valid-token')
        ? [{ token_id: 9, id: 1, username: 'admin', display_name: 'Admin', role: 'admin' }]
        : [];
    }
    return [];
  };
  const app = express();
  app.use('/api/auth', authRouter);
  app.use('/api', requireApiAuth);
  app.get('/api/ping', (req, res) => res.json({ user: req.user.username }));
  const server = await listen(app);

  try {
    const anonymous = await fetch(urlOf(server, '/api/ping'));
    assert.equal(anonymous.status, 401);

    const me = await fetch(urlOf(server, '/api/auth/me'));
    assert.equal(me.status, 401);

    const authed = await fetch(urlOf(server, '/api/ping'), { headers: { Cookie: 'fefo_session=valid-token' } });
    assert.equal(authed.status, 200);
    assert.deepEqual(await authed.json(), { user: 'admin' });
  } finally {
    server.close();
  }
});

test('page guard redirects anonymous visitors to login with a next parameter', async () => {
  queryImpl = async () => [];
  const app = express();
  app.get('/index.html', requirePageAuth, (req, res) => res.send('ok'));
  const server = await listen(app);

  try {
    const res = await fetch(urlOf(server, '/index.html'), { redirect: 'manual' });
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), '/login.html?next=%2Findex.html');
  } finally {
    server.close();
  }
});

test('admin guard rejects other authenticated roles', async () => {
  const app = express();
  app.use((req, res, next) => {
    req.user = { role: req.headers['x-role'] || 'stocker' };
    next();
  });
  app.get('/admin', requireAdmin, (req, res) => res.send('ok'));
  const server = await listen(app);

  try {
    const forbidden = await fetch(urlOf(server, '/admin'));
    assert.equal(forbidden.status, 403);
    assert.deepEqual(await forbidden.json(), { error: 'Administrator access required' });

    const allowed = await fetch(urlOf(server, '/admin'), { headers: { 'X-Role': 'admin' } });
    assert.equal(allowed.status, 200);
  } finally {
    server.close();
  }
});
