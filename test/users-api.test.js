const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const database = require('../lib/database');
const { verifyPassword } = require('../lib/password');

const users = new Map([
  [1, { id: 1, username: 'admin', display_name: 'Admin', role: 'admin', is_active: true }],
  [2, { id: 2, username: 'stocker', display_name: 'Stocker', role: 'stocker', is_active: true }],
]);
const calls = [];
let nextUserId = 3;

database.query = async (sql, params = []) => {
  calls.push({ sql, params });
  if (sql.startsWith('SELECT id, role, is_active FROM users WHERE id = ?')) {
    const user = users.get(Number(params[0]));
    return user ? [{ id: user.id, role: user.role, is_active: user.is_active }] : [];
  }
  if (sql.startsWith('SELECT COUNT(*) AS total FROM users')) {
    const count = [...users.values()].filter(user =>
      user.id !== Number(params[0]) && user.role === 'admin' && user.is_active
    ).length;
    return [{ total: count }];
  }
  if (sql.startsWith('INSERT INTO users')) {
    const [username, password_hash, display_name, role] = params;
    if ([...users.values()].some(user => user.username === username)) {
      const error = new Error('Duplicate username');
      error.code = 'ER_DUP_ENTRY';
      throw error;
    }
    users.set(nextUserId, { id: nextUserId, username, password_hash, display_name, role, is_active: true });
    return { insertId: nextUserId++ };
  }
  if (sql.startsWith('UPDATE users SET username')) {
    const [username, display_name, role, is_active, ...tail] = params;
    const userId = Number(tail[tail.length - 1]);
    const user = users.get(userId);
    if (user) Object.assign(user, { username, display_name, role, is_active });
    return { affectedRows: user ? 1 : 0 };
  }
  if (sql.startsWith('UPDATE users SET is_active = FALSE')) {
    const user = users.get(Number(params[0]));
    if (user) user.is_active = false;
    return { affectedRows: user ? 1 : 0 };
  }
  return { affectedRows: 1 };
};

const usersRouter = require('../routes/users');

async function request(method, urlPath, { role = 'admin', id = 1, body } = {}) {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = { id, role };
    next();
  });
  app.use('/api/users', usersRouter);
  app.use((error, req, res, next) => res.status(error.status || 500).json({ error: error.message }));
  const server = app.listen(0);
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/users${urlPath}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  } finally {
    server.close();
  }
}

test('only admins can use user-management API endpoints', async () => {
  const callCount = calls.length;
  const result = await request('POST', '', {
    role: 'stocker',
    body: { username: 'newuser', password: 'secure-pass', display_name: 'New User', role: 'cashier' },
  });
  assert.equal(result.status, 403);
  assert.equal(calls.length, callCount);
});

test('admins create users with a server-generated password hash', async () => {
  const result = await request('POST', '', {
    body: { username: 'newuser', password: 'secure-pass', display_name: 'New User', role: 'cashier' },
  });
  assert.equal(result.status, 201);
  assert.equal(result.body.username, 'newuser');
  assert.equal(result.body.role, 'cashier');
  assert.equal(Object.prototype.hasOwnProperty.call(result.body, 'password_hash'), false);

  const storedUser = users.get(result.body.id);
  assert.equal(verifyPassword('secure-pass', storedUser.password_hash), true);
});

test('admins cannot deactivate themselves or the last active administrator', async () => {
  const selfDelete = await request('DELETE', '/1');
  assert.equal(selfDelete.status, 409);

  const lastAdmin = await request('DELETE', '/1', { id: 2 });
  assert.equal(lastAdmin.status, 409);
  assert.equal(users.get(1).is_active, true);
});

test('deleting another user deactivates the account and revokes its web sessions', async () => {
  const result = await request('DELETE', '/2');
  assert.equal(result.status, 200);
  assert.equal(users.get(2).is_active, false);
  assert.ok(calls.some(call => call.sql.startsWith('UPDATE api_tokens SET is_active = FALSE')));
});
