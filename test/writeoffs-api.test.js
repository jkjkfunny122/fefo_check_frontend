const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const database = require('../lib/database');

let lot = { quantity: 12 };
let pendingWriteoff = null;
const inserts = [];
database.query = async (sql, params = []) => {
  if (sql.startsWith('SELECT quantity FROM lots')) {
    return lot ? [{ quantity: lot.quantity }] : [];
  }
  if (sql.includes("status = 'pending'")) {
    return pendingWriteoff ? [pendingWriteoff] : [];
  }
  if (sql.startsWith('INSERT INTO writeoffs')) {
    inserts.push({ sql, params });
    return { insertId: 7 };
  }
  throw new Error(`Unexpected query: ${sql}`);
};

const writeoffsRouter = require('../routes/writeoffs');

async function postWriteoff(body) {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = { id: 41 };
    next();
  });
  app.use('/api/writeoffs', writeoffsRouter);
  app.use((error, req, res, next) => res.status(error.status || 500).json({ error: error.message }));
  const server = app.listen(0);
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/writeoffs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  } finally {
    server.close();
  }
}

test('write-off creation uses the lot balance and authenticated user', async () => {
  lot = { quantity: 12 };
  inserts.length = 0;
  const result = await postWriteoff({
    lot_id: 3, reason: 'other', notes: 'บรรจุภัณฑ์เสียหาย',
    quantity: 999, user_id: 999,
  });

  assert.equal(result.status, 201);
  assert.equal(result.body.quantity, 12);
  assert.equal(result.body.status, 'pending');
  assert.deepEqual(inserts[0].params.slice(1), [3, 12, 'other', 'บรรจุภัณฑ์เสียหาย', 41]);
});

test('other reasons require a description and unsupported reasons are rejected', async () => {
  const missingDescription = await postWriteoff({ lot_id: 3, reason: 'other' });
  assert.equal(missingDescription.status, 400);
  const unsupportedReason = await postWriteoff({ lot_id: 3, reason: 'adjustment' });
  assert.equal(unsupportedReason.status, 400);
});

test('write-off creation rejects missing lots and lots without stock', async () => {
  lot = null;
  const missing = await postWriteoff({ lot_id: 3, reason: 'expired' });
  assert.equal(missing.status, 404);

  lot = { quantity: 0 };
  const empty = await postWriteoff({ lot_id: 3, reason: 'damaged' });
  assert.equal(empty.status, 409);
});

test('write-off creation rejects another pending request for the same lot', async () => {
  lot = { quantity: 12 };
  pendingWriteoff = { id: 8 };
  const result = await postWriteoff({ lot_id: 3, reason: 'damaged' });
  assert.equal(result.status, 409);
  assert.match(result.body.error, /awaiting approval/);
  pendingWriteoff = null;
});
