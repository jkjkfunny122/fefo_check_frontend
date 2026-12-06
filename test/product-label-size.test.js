const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const database = require('../lib/database');

const products = new Set([1, 2]);
const labelSizes = new Map();
const calls = [];

database.query = async (sql, params) => {
  calls.push({ sql, params });
  if (sql.includes('LEFT JOIN product_label_sizes')) {
    const [productId] = params;
    if (!products.has(productId)) return [];
    const size = labelSizes.get(productId);
    return [{
      product_id: productId,
      width_mm: size ? size.width_mm : null,
      height_mm: size ? size.height_mm : null,
    }];
  }
  if (sql.startsWith('INSERT INTO product_label_sizes')) {
    const [productId, width, height] = params;
    if (!products.has(productId)) {
      const error = new Error('Product does not exist');
      error.code = 'ER_NO_REFERENCED_ROW_2';
      throw error;
    }
    labelSizes.set(productId, { width_mm: width, height_mm: height });
    return { affectedRows: 1 };
  }
  throw new Error(`Unexpected query: ${sql}`);
};

const productsRouter = require('../routes/products');

async function request(method, urlPath, body) {
  const app = express();
  app.use(express.json());
  app.use('/api/products', productsRouter);
  app.use((error, req, res, next) => res.status(error.status || 500).json({ error: error.message }));
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const response = await fetch(`http://127.0.0.1:${port}/api/products${urlPath}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  } finally {
    server.close();
  }
}

test('label size API uses shared defaults until a product-specific size is saved', async () => {
  labelSizes.delete(1);
  const defaultResult = await request('GET', '/1/label-size');
  assert.equal(defaultResult.status, 200);
  assert.deepEqual(defaultResult.body, {
    product_id: 1, width_mm: 50, height_mm: 30, is_custom: false,
  });

  const savedResult = await request('PUT', '/1/label-size', { width_mm: 35, height_mm: 20 });
  assert.equal(savedResult.status, 200);
  assert.deepEqual(savedResult.body, {
    product_id: 1, width_mm: 35, height_mm: 20, is_custom: true,
  });
  assert.match(calls.at(-1).sql, /ON DUPLICATE KEY UPDATE/);

  const persistedResult = await request('GET', '/1/label-size');
  assert.deepEqual(persistedResult.body, savedResult.body);
});

test('label sizes are isolated by product and validate dimensions', async () => {
  labelSizes.delete(2);
  const result = await request('GET', '/2/label-size');
  assert.deepEqual(result.body, {
    product_id: 2, width_mm: 50, height_mm: 30, is_custom: false,
  });

  const before = calls.length;
  const invalid = await request('PUT', '/2/label-size', { width_mm: 19, height_mm: 201 });
  assert.equal(invalid.status, 400);
  assert.equal(calls.length, before);
});

test('label size endpoints reject missing products and invalid product IDs', async () => {
  const missing = await request('GET', '/99/label-size');
  assert.equal(missing.status, 404);
  const invalidId = await request('GET', '/not-an-id/label-size');
  assert.equal(invalidId.status, 400);
  const invalidReference = await request('PUT', '/99/label-size', { width_mm: 50, height_mm: 30 });
  assert.equal(invalidReference.status, 404);
});
