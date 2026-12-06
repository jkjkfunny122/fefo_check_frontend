const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '..', 'routes', 'invoices.js'), 'utf8');

function createRoute() {
  const handlers = {};
  const calls = [];
  const router = {
    get: (route, handler) => { handlers[`GET ${route}`] = handler; },
    post: (route, handler) => { handlers[`POST ${route}`] = handler; },
  };
  const context = {
    module: { exports: {} },
    require: name => {
      if (name === 'express') return { Router: () => router };
      if (name === '../lib/database') return { query: async () => [], getConnection: async () => ({}) };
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

test('invoice list supports search, status, and payment method filters', async () => {
  const { handler, calls } = createRoute();
  let result;
  await handler({
    query: { search: ' INV-2 ', status: 'cancelled', payment_method: 'cash', page: '2' },
  }, {
    json: body => { result = body; },
  }, error => { throw error; });

  assert.match(calls[0].sql, /LOWER\(i\.invoice_number\)/);
  assert.match(calls[0].sql, /LOWER\(u\.display_name\)/);
  assert.match(calls[0].sql, /i\.status = \?/);
  assert.match(calls[0].sql, /i\.payment_method = \?/);
  assert.deepEqual(calls[0].params, ['INV-2', 'INV-2', 'cancelled', 'cash']);
  assert.equal(calls[0].page, '2');
  assert.equal(result.data.length, 0);
});

test('invoice list rejects unsupported filters', async () => {
  const { handler, calls } = createRoute();
  let statusCode;
  await handler({ query: { status: 'pending' } }, {
    status: code => {
      statusCode = code;
      return { json: body => body };
    },
  }, error => { throw error; });

  assert.equal(statusCode, 400);
  assert.equal(calls.length, 0);
});
