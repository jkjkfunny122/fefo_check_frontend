const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '..', 'routes', 'lots.js'), 'utf8');

function createRoute() {
  const handlers = {};
  const calls = [];
  const router = {
    get: (route, handler) => { handlers[`GET ${route}`] = handler; },
    post: (route, handler) => { handlers[`POST ${route}`] = handler; },
    put: (route, handler) => { handlers[`PUT ${route}`] = handler; },
    delete: (route, handler) => { handlers[`DELETE ${route}`] = handler; },
  };
  const context = {
    module: { exports: {} },
    require: name => {
      if (name === 'express') return { Router: () => router };
      if (name === 'crypto') return { randomInt: () => 1 };
      if (name === '../lib/database') return { query: async () => [] };
      if (name === '../lib/pagination') return {
        paginate: async (sql, params, page) => {
          calls.push({ sql, params: Array.from(params), page });
          return { data: [], pagination: { page: 1, totalItems: 0, totalPages: 0 } };
        },
      };
      throw new Error(`Unexpected module: ${name}`);
    },
  };
  vm.runInNewContext(script, context);
  return { handler: handlers['GET /'], calls };
}

test('lot list combines search, expiry, and operational status filters', async () => {
  const { handler, calls } = createRoute();
  let result;
  await handler({
    query: { search: ' Milk ', status: 'expired', lot_status: 'damaged', page: '3' },
  }, {
    json: body => { result = body; },
  }, error => { throw error; });

  assert.match(calls[0].sql, /l\.expiry_date < CURDATE\(\)/);
  assert.match(calls[0].sql, /l\.status = \?/);
  assert.match(calls[0].sql, /LOWER\(l\.lot_code\)/);
  assert.match(calls[0].sql, /LOWER\(l\.barcode\)/);
  assert.match(calls[0].sql, /LOWER\(p\.product_name\)/);
  assert.match(calls[0].sql, /LOWER\(p\.product_code\)/);
  assert.deepEqual(calls[0].params, ['damaged', 'Milk', 'Milk', 'Milk', 'Milk']);
  assert.equal(calls[0].page, '3');
  assert.equal(result.data.length, 0);
});

test('lot list rejects unsupported filters', async () => {
  const { handler, calls } = createRoute();
  let statusCode;
  await handler({ query: { lot_status: 'expired' } }, {
    status: code => {
      statusCode = code;
      return { json: body => body };
    },
  }, error => { throw error; });

  assert.equal(statusCode, 400);
  assert.equal(calls.length, 0);
});
