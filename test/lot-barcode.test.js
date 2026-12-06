const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const database = require('../lib/database');

let lot;
database.query = async () => (lot ? [lot] : []);

const lotsRouter = require('../routes/lots');

async function lookupBarcode(code) {
  const app = express();
  app.use('/api/lots', lotsRouter);
  app.use((error, req, res, next) => res.status(error.status || 500).json({ error: error.message }));
  const server = app.listen(0);
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/lots/barcode/${code}`);
    return { status: response.status, body: await response.json() };
  } finally {
    server.close();
  }
}

test('barcode lookup rejects inactive products', async () => {
  lot = { id: 3, product_is_active: 0 };
  const result = await lookupBarcode('LOT-003');

  assert.equal(result.status, 409);
  assert.equal(result.body.error, 'Product is inactive');
});

test('barcode lookup returns lots for active products', async () => {
  lot = { id: 3, product_is_active: 1, status: 'active' };
  const result = await lookupBarcode('LOT-003');

  assert.equal(result.status, 200);
  assert.equal(result.body.id, 3);
});

test('barcode lookup returns 404 for unknown lots', async () => {
  lot = null;
  const result = await lookupBarcode('UNKNOWN');

  assert.equal(result.status, 404);
  assert.equal(result.body.error, 'Lot not found');
});
