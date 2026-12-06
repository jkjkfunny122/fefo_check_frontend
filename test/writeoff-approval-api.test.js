const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const database = require('../lib/database');

let writeoff;
let lotQuantity;
let movement;
let committed;
let rolledBack;
let released;
let stockUpdates;

database.query = async () => [];
database.getConnection = async () => ({
  beginTransaction: async () => {},
  commit: async () => { committed = true; },
  rollback: async () => { rolledBack = true; },
  release: () => { released = true; },
  execute: async (sql, params) => {
    if (sql.startsWith('SELECT * FROM writeoffs')) return [writeoff ? [writeoff] : []];
    if (sql.startsWith('SELECT quantity FROM lots')) return [lotQuantity === null ? [] : [{ quantity: lotQuantity }]];
    if (sql.startsWith('UPDATE writeoffs')) {
      if (writeoff) writeoff.status = 'approved';
      return [{ affectedRows: 1 }];
    }
    if (sql.startsWith('UPDATE lots')) {
      stockUpdates += 1;
      lotQuantity -= params[0];
      return [{ affectedRows: 1 }];
    }
    if (sql.startsWith('INSERT INTO stock_movements')) {
      movement = { sql, params };
      return [{ insertId: 5 }];
    }
    throw new Error(`Unexpected query: ${sql}`);
  },
});

const writeoffsRouter = require('../routes/writeoffs');

async function approve(urlPath, userId = 41) {
  const app = express();
  app.use((req, res, next) => {
    req.user = { id: userId, role: 'stocker' };
    next();
  });
  app.use('/api/writeoffs', writeoffsRouter);
  app.use((error, req, res, next) => res.status(error.status || 500).json({ error: error.message }));
  const server = app.listen(0);
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/writeoffs${urlPath}`, {
      method: 'POST',
    });
    return { status: response.status, body: await response.json() };
  } finally {
    server.close();
  }
}

function reset({ status = 'pending', quantity = 4, available = 10 } = {}) {
  writeoff = { id: 8, lot_id: 3, quantity, reason: 'damaged', user_id: 12, status };
  lotQuantity = available;
  movement = null;
  committed = false;
  rolledBack = false;
  released = false;
  stockUpdates = 0;
}

test('approval updates the write-off, deducts stock, and records the approver', async () => {
  reset();
  const result = await approve('/8/approve', 41);
  assert.equal(result.status, 200);
  assert.equal(writeoff.status, 'approved');
  assert.equal(lotQuantity, 6);
  assert.deepEqual(movement.params, [3, 'adjustment', 4, 41, '8']);
  assert.equal(committed, true);
  assert.equal(rolledBack, false);
  assert.equal(released, true);
});

test('non-pending write-offs cannot be approved twice', async () => {
  reset({ status: 'approved' });
  const result = await approve('/8/approve');
  assert.equal(result.status, 409);
  assert.equal(stockUpdates, 0);
  assert.equal(rolledBack, true);
});

test('approval fails without deducting when the lot has insufficient stock', async () => {
  reset({ quantity: 11, available: 10 });
  const result = await approve('/8/approve');
  assert.equal(result.status, 409);
  assert.equal(stockUpdates, 0);
  assert.equal(rolledBack, true);
});

test('missing write-offs return 404', async () => {
  reset();
  writeoff = null;
  const result = await approve('/8/approve');
  assert.equal(result.status, 404);
  assert.equal(stockUpdates, 0);
  assert.equal(rolledBack, true);
});
