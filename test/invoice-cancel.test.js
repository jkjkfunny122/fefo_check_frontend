const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const database = require('../lib/database');

const calls = [];
let invoiceItems = [];
let productIsActive = 1;
let rolledBack = false;
database.query = async () => [];
database.getConnection = async () => ({
  beginTransaction: async () => {},
  commit: async () => {},
  rollback: async () => { rolledBack = true; },
  release: () => {},
  execute: async (sql, params) => {
    calls.push({ sql, params });
    if (sql.startsWith('SELECT id, invoice_number, status')) {
      return [[{ id: 15, invoice_number: 'INV-0015', status: 'completed' }]];
    }
    if (sql.startsWith('SELECT * FROM invoice_items')) return [invoiceItems];
    if (sql.includes('FROM lots l')) {
      return [[{
        id: 3,
        product_id: 1,
        quantity: 10,
        status: 'active',
        product_is_active: productIsActive,
        is_expired: 0,
        unit_price: 20,
      }]];
    }
    if (sql.startsWith('INSERT INTO invoices')) return [{ insertId: 22 }];
    return [{ affectedRows: 1 }];
  },
});

const invoicesRouter = require('../routes/invoices');

async function request(method, urlPath, body) {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = { id: 9 };
    next();
  });
  app.use('/api/invoices', invoicesRouter);
  app.use((error, req, res, next) => res.status(error.status || 500).json({ error: error.message }));
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const response = await fetch(`http://127.0.0.1:${port}/api/invoices${urlPath}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  } finally {
    server.close();
  }
}

test('sale records a stock movement note naming the invoice', async () => {
  calls.length = 0;
  productIsActive = 1;
  const result = await request('POST', '', { items: [{ lot_id: 3, quantity: 2 }], payment_method: 'cash' });
  assert.equal(result.status, 201);
  const movement = calls.find(call => call.sql.includes("'sold'"));
  assert.deepEqual(movement.params, [3, 2, 9, 22, 'ขายสินค้าตามบิล ' + result.body.invoice_number]);
});

test('sale rejects inactive products before creating an invoice', async () => {
  calls.length = 0;
  rolledBack = false;
  productIsActive = 0;
  const result = await request('POST', '', { items: [{ lot_id: 3, quantity: 2 }], payment_method: 'cash' });
  productIsActive = 1;

  assert.equal(result.status, 409);
  assert.equal(result.body.error, 'Product is inactive');
  assert.equal(calls.some(call => call.sql.startsWith('INSERT INTO invoices')), false);
  assert.equal(rolledBack, true);
});

test('cancel rejects a request where an item is missing an action', async () => {
  calls.length = 0;
  invoiceItems = [{ id: 7, lot_id: 3, quantity: 2 }, { id: 8, lot_id: 4, quantity: 5 }];
  const result = await request('POST', '/15/cancel', { items: [{ id: '7', action: 'dispose' }] });
  assert.equal(result.status, 400);
  assert.equal(calls.some(call => call.sql.startsWith('UPDATE')), false);
});

test('cancel records disposed items as write-offs and returns the others to their lots', async () => {
  calls.length = 0;
  invoiceItems = [{ id: 7, lot_id: 3, quantity: 2 }, { id: 8, lot_id: 4, quantity: 5 }];
  const result = await request('POST', '/15/cancel', {
    items: [{ id: '7', action: 'dispose' }, { id: '8', action: 'return' }],
  });
  assert.equal(result.status, 200);

  const writeoff = calls.find(call => call.sql.startsWith('INSERT INTO writeoffs'));
  assert.match(writeoff.sql, /'approved'/);
  assert.deepEqual(writeoff.params.slice(1), [3, 2, 'ยกเลิกบิล INV-0015', 9]);

  const lotUpdates = calls.filter(call => call.sql.startsWith('UPDATE lots'));
  assert.deepEqual(lotUpdates.map(call => call.params), [[5, 4]]);

  const returnMovement = calls.find(call => call.sql.includes("'returned'"));
  assert.equal(returnMovement.params[4], 'ยกเลิกบิล INV-0015 (คืนเข้า Lot)');
});
