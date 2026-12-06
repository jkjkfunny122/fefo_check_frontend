const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');

function createRoute(file) {
  const handlers = {};
  const calls = [];
  const router = {
    get: (route, handler) => { handlers[`GET ${route}`] = handler; },
    post() {},
    put() {},
    delete() {},
    use() {},
  };
  const context = {
    module: { exports: {} },
    require: name => {
      if (name === 'express') return { Router: () => router };
      if (name === '../lib/database') return { query: async () => [], getConnection: async () => ({}) };
      if (name === '../lib/pagination') return {
        paginate: async (sql, params, page) => {
          calls.push({ sql, params: Array.from(params), page });
          return { data: [], pagination: { page: Number(page || 1), totalItems: 0, totalPages: 0 } };
        },
      };
      if (name === '../lib/password') return { hashPassword: () => 'hash' };
      if (name === '../lib/auth') return { requireAdmin() {} };
      throw new Error(`Unexpected module: ${name}`);
    },
  };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'routes', file), 'utf8'), context);
  return { handler: handlers['GET /'], calls };
}

async function callList(handler, query) {
  let statusCode = 200;
  let body;
  await handler({ query }, {
    status(code) {
      statusCode = code;
      return this;
    },
    json(result) {
      body = result;
      return this;
    },
  }, error => { throw error; });
  return { statusCode, body };
}

test('write-off list searches its identifiers, product, lot, reason, notes and requester with status', async () => {
  const { handler, calls } = createRoute('writeoffs.js');
  const result = await callList(handler, { status: 'pending', search: ' milk & ', page: '2' });

  assert.match(calls[0].sql, /w\.writeoff_code/);
  assert.match(calls[0].sql, /p\.product_name/);
  assert.match(calls[0].sql, /l\.lot_code/);
  assert.match(calls[0].sql, /w\.reason/);
  assert.match(calls[0].sql, /w\.notes/);
  assert.match(calls[0].sql, /u\.display_name/);
  assert.deepEqual(calls[0].params, ['pending', ...Array(7).fill('milk &')]);
  assert.equal(calls[0].page, '2');
  assert.equal(result.statusCode, 200);
});

test('stock movement list searches visible movement fields while preserving its type filter', async () => {
  const { handler, calls } = createRoute('stock-movements.js');
  const result = await callList(handler, { type: 'out', search: 'L1' });

  assert.match(calls[0].sql, /sm\.movement_type/);
  assert.match(calls[0].sql, /p\.product_name/);
  assert.match(calls[0].sql, /l\.lot_code/);
  assert.match(calls[0].sql, /u\.display_name/);
  assert.match(calls[0].sql, /sm\.notes/);
  assert.match(calls[0].sql, /รับเข้า/);
  assert.deepEqual(calls[0].params, ['out', ...Array(8).fill('L1')]);
  assert.equal(result.statusCode, 200);
});

test('user list searches username, display name and role while preserving status', async () => {
  const { handler, calls } = createRoute('users.js');
  const result = await callList(handler, { status: 'inactive', search: ' Nok ' });

  assert.match(calls[0].sql, /username/);
  assert.match(calls[0].sql, /display_name/);
  assert.match(calls[0].sql, /LOWER\(role\)/);
  assert.match(calls[0].sql, /ผู้ดูแลระบบ/);
  assert.deepEqual(calls[0].params, [0, ...Array(5).fill('Nok')]);
  assert.equal(result.statusCode, 200);
});

test('list endpoints reject non-string or overlong search values', async () => {
  for (const file of ['writeoffs.js', 'stock-movements.js', 'users.js']) {
    for (const search of [['multiple', 'values'], 'x'.repeat(101)]) {
      const { handler, calls } = createRoute(file);
      const result = await callList(handler, { search });
      assert.equal(result.statusCode, 400, file);
      assert.equal(calls.length, 0, file);
    }
  }
});
