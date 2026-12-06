const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '..', 'routes', 'products.js'), 'utf8');

function createRoute() {
  const handlers = {};
  const calls = [];
  const router = {
    get: (route, handler) => { handlers[route] = handler; },
    post() {},
    put() {},
    delete() {},
  };
  const context = {
    module: { exports: {} },
    require: (name) => {
      if (name === 'express') return { Router: () => router };
      if (name === '../lib/database') return { query: async () => [{ total: 25 }] };
      if (name === '../lib/pagination') return {
        paginate: async (sql, params, page) => {
          calls.push({ sql, params: Array.from(params), page });
          return { data: [], pagination: { page: Number(page || 1), totalItems: params.length ? 12 : 25 } };
        },
      };
      throw new Error(`Unexpected module: ${name}`);
    },
  };
  vm.runInNewContext(script, context);
  return { handler: handlers['/'], calls };
}

test('search filters by code or name while totalProducts remains unfiltered', async () => {
  const { handler, calls } = createRoute();
  let result;
  await handler({ query: { search: ' Milk% ', page: '2' } }, { json: (body) => { result = body; } }, (error) => { throw error; });
  assert.match(calls[0].sql, /LOCATE\(LOWER\(\?\), LOWER\(product_code\)\)/);
  assert.match(calls[0].sql, /LOCATE\(LOWER\(\?\), LOWER\(product_name\)\)/);
  assert.deepEqual(calls[0].params, ['Milk%', 'Milk%']);
  assert.equal(calls[0].page, '2');
  assert.equal(result.pagination.totalItems, 12);
  assert.equal(result.totalProducts, 25);
});

test('status filter selects inactive products without client-side filtering', async () => {
  const { handler, calls } = createRoute();
  let result;
  await handler({ query: { status: 'inactive' } }, { json: (body) => { result = body; } }, (error) => { throw error; });
  assert.match(calls[0].sql, /WHERE is_active = FALSE/);
  assert.deepEqual(calls[0].params, []);
  assert.equal(result.totalProducts, 25);
});

test('unfiltered requests use the total from pagination', async () => {
  const { handler, calls } = createRoute();
  let result;
  await handler({ query: {} }, { json: (body) => { result = body; } }, (error) => { throw error; });
  assert.equal(result.totalProducts, 25);
  assert.deepEqual(calls[0].params, []);
});
