const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const serverScript = fs.readFileSync(path.join(__dirname, '..', 'lib', 'pagination.js'), 'utf8');
const clientScript = fs.readFileSync(path.join(__dirname, '..', 'public', 'asset', 'js', 'pagination.js'), 'utf8');

function createServerPagination(total) {
  const calls = [];
  const context = {
    module: { exports: {} },
    require: () => ({
      query: async (sql, params) => {
        calls.push({ sql, params });
        if (sql.startsWith('SELECT COUNT')) return [{ total }];
        const offset = Number(sql.match(/OFFSET (\d+)$/)[1]);
        return Array.from({ length: Math.min(10, Math.max(0, total - offset)) }, (_, i) => ({ id: offset + i }));
      },
    }),
  };
  vm.runInNewContext(serverScript, context);
  return { paginate: context.module.exports.paginate, calls };
}

test('pagination limits results and reports total and requested page', async () => {
  const { paginate, calls } = createServerPagination(23);
  const result = await paginate('SELECT * FROM products ORDER BY id', [], '2');
  assert.equal(result.data.length, 10);
  assert.equal(result.data[0].id, 10);
  assert.equal(result.pagination.page, 2);
  assert.equal(result.pagination.totalPages, 3);
  assert.equal(result.pagination.totalItems, 23);
  assert.match(calls[1].sql, /LIMIT 10 OFFSET 10$/);
  const last = await paginate('SELECT * FROM products ORDER BY id', [], '3');
  assert.equal(last.data.length, 3);
});

test('empty data and invalid page values are handled explicitly', async () => {
  const { paginate, calls } = createServerPagination(0);
  const result = await paginate('SELECT * FROM products ORDER BY id', [], undefined);
  assert.equal(result.data.length, 0);
  assert.equal(result.pagination.totalPages, 0);
  for (const page of ['0', '-1', '1.5', 'abc', '9007199254740991', ['1']]) {
    await assert.rejects(paginate('SELECT * FROM products', [], page), { status: 400 });
  }
  assert.equal(calls.length, 2);
});

test('client fetches all pages for complete statistics', async () => {
  const calls = [];
  const context = {
    fetch: async (url) => {
      calls.push(url);
      const page = Number(new URL(url, 'http://localhost').searchParams.get('page'));
      return {
        ok: true,
        json: async () => ({
          data: Array.from({ length: page === 3 ? 3 : 10 }, (_, i) => (page - 1) * 10 + i),
          pagination: { page, pageSize: 10, totalPages: 3 },
        }),
      };
    },
  };
  vm.runInNewContext(clientScript, context);
  const result = await context.fetchAllPages('/api/products');
  assert.equal(result.length, 23);
  assert.equal(result[22], 22);
  assert.deepEqual(calls, ['/api/products?page=1', '/api/products?page=2', '/api/products?page=3']);
});
