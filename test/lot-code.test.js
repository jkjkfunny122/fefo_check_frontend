const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const database = require('../lib/database');

const LOT_CODE_PATTERN = /^LOT-\d{6}-\d{4}$/;
let existingCodes = new Set();
let forcedDuplicateChecks = 0;
let inserts = [];

database.query = async (sql, params) => {
  if (sql.startsWith('SELECT id FROM lots WHERE')) {
    const [value] = params;
    if (forcedDuplicateChecks > 0) {
      forcedDuplicateChecks -= 1;
      return [{ id: 1 }];
    }
    return existingCodes.has(value) ? [{ id: 1 }] : [];
  }
  if (sql.startsWith('INSERT INTO lots')) {
    inserts.push(Array.from(params));
    return { insertId: 99 };
  }
  return [];
};

const lotsRouter = require('../routes/lots');

async function postLot(body) {
  const app = express();
  app.use(express.json());
  app.use('/api/lots', lotsRouter);
  app.use((error, req, res, next) => res.status(error.status || 500).json({ error: error.message }));
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const response = await fetch(`http://127.0.0.1:${port}/api/lots`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  } finally {
    server.close();
  }
}

const baseLot = { product_id: 1, quantity: 10, expiry_date: '2030-01-31' };

test('omitted lot_code is generated and reused as the barcode', async () => {
  inserts = [];
  existingCodes = new Set();
  const result = await postLot(baseLot);

  assert.equal(result.status, 201);
  const [lotCode, , , , , barcode] = inserts[0];
  assert.match(lotCode, LOT_CODE_PATTERN);
  assert.equal(barcode, lotCode);
  assert.equal(result.body.lot_code, lotCode);
});

test('generated lot_code retries when the first candidate is taken', async () => {
  inserts = [];
  existingCodes = new Set();
  forcedDuplicateChecks = 1;
  const result = await postLot(baseLot);

  assert.equal(result.status, 201);
  assert.equal(inserts.length, 1);
  assert.match(inserts[0][0], LOT_CODE_PATTERN);
});

test('manually supplied lot_code that already exists is still rejected', async () => {
  inserts = [];
  existingCodes = new Set(['MANUAL-1']);
  const result = await postLot({ ...baseLot, lot_code: 'MANUAL-1' });

  assert.equal(result.status, 409);
  assert.equal(inserts.length, 0);
});
