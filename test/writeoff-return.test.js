const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const database = require('../lib/database');

const calls = [];
let writeoffRow = null;
database.query = async () => [];
database.getConnection = async () => ({
  beginTransaction: async () => {},
  commit: async () => {},
  rollback: async () => {},
  release: () => {},
  execute: async (sql, params) => {
    calls.push({ sql, params });
    if (sql.includes('FROM writeoffs WHERE id = ? FOR UPDATE')) {
      return [writeoffRow ? [writeoffRow] : []];
    }
    return [{ affectedRows: 1 }];
  },
});

const writeoffsRouter = require('../routes/writeoffs');

async function request(urlPath, role = 'stocker') {
  const app = express();
  app.use((req, res, next) => {
    req.user = { id: 4, role };
    next();
  });
  app.use('/api/writeoffs', writeoffsRouter);
  app.use((error, req, res, next) => res.status(error.status || 500).json({ error: error.message }));
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const response = await fetch(`http://127.0.0.1:${port}/api/writeoffs${urlPath}`, { method: 'POST' });
    return { status: response.status, body: await response.json() };
  } finally {
    server.close();
  }
}

test('approved write-off is returned to its lot with a movement note', async () => {
  calls.length = 0;
  writeoffRow = { id: 7, writeoff_code: 'WO-20260101-ABC', lot_id: 3, quantity: 5, status: 'approved', user_id: 2 };
  const result = await request('/7/return-stock');
  assert.equal(result.status, 200);

  const statusUpdate = calls.find(call => call.sql.startsWith('UPDATE writeoffs SET status'));
  assert.deepEqual(statusUpdate.params, ['returned', '7']);
  const lotUpdate = calls.find(call => call.sql.startsWith('UPDATE lots SET quantity = quantity +'));
  assert.deepEqual(lotUpdate.params, [5, 3]);
  const movement = calls.find(call => call.sql.includes("'returned'"));
  assert.deepEqual(Array.from(movement.params), [3, 5, 4, '7', 'คืนสต็อกจากการตัดจ่าย WO-20260101-ABC']);
});

test('write-off that is not approved cannot be returned to stock', async () => {
  calls.length = 0;
  writeoffRow = { id: 8, writeoff_code: 'WO-20260101-DEF', lot_id: 3, quantity: 2, status: 'pending', user_id: 2 };
  const result = await request('/8/return-stock');
  assert.equal(result.status, 409);
  assert.equal(calls.some(call => call.sql.startsWith('UPDATE lots')), false);
});

test('missing write-off returns 404', async () => {
  writeoffRow = null;
  const result = await request('/99/return-stock');
  assert.equal(result.status, 404);
});

test('cashiers cannot return write-offs to stock', async () => {
  calls.length = 0;
  const result = await request('/7/return-stock', 'cashier');

  assert.equal(result.status, 403);
  assert.equal(result.body.error, 'Cashiers cannot return write-offs to stock');
  assert.equal(calls.length, 0);
});
