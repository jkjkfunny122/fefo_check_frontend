const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'public', 'user-management.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function createPage(fetch) {
  const elements = {};
  for (const id of ['totalUsers', 'activeUsers', 'adminCount', 'stockerCount', 'usersBody', 'activityList', 'filterStatus', 'menuToggle']) {
    elements[id] = { textContent: '', innerHTML: '', addEventListener() {} };
  }
  const errors = [];
  const context = {
    document: { getElementById: id => elements[id], addEventListener() {} },
    fetch,
    console: { error: (...args) => errors.push(args) },
  };
  vm.createContext(context);
  vm.runInContext(script, context);
  return { context, elements, errors };
}

test('user cards are rendered from the summary API', async () => {
  const page = createPage(async url => {
    assert.equal(url, '/api/users/summary');
    return {
      ok: true,
      json: async () => ({ totalCount: 6, activeCount: 5, adminCount: 1, stockerCount: 3 }),
    };
  });
  await page.context.loadSummary();
  assert.equal(page.elements.totalUsers.textContent, 6);
  assert.equal(page.elements.activeUsers.textContent, 5);
  assert.equal(page.elements.adminCount.textContent, 1);
  assert.equal(page.elements.stockerCount.textContent, 3);
  assert.equal(page.errors.length, 0);
});

test('status filter requests filtered users from the API', async () => {
  const requested = [];
  const page = createPage(async url => {
    requested.push(url);
    return {
      ok: true,
      json: async () => ({
        data: [{ username: 'somchai', display_name: 'Somchai', role: 'stocker', is_active: 0, updated_at: '2026-01-01 10:00:00' }],
        pagination: { page: 1, pageSize: 10, totalItems: 1, totalPages: 1 },
      }),
    };
  });
  vm.runInContext(fs.readFileSync(path.join(root, 'public', 'asset', 'js', 'pagination.js'), 'utf8'), page.context);
  page.elements.usersBody.closest = () => ({ parentElement: { insertAdjacentElement() {} } });
  page.context.document.createElement = () => ({ querySelectorAll: () => [{}, {}], querySelector: () => ({}), setAttribute() {} });

  await page.context.loadData('inactive');
  assert.deepEqual(requested, ['/api/users?status=inactive&page=1']);
  assert.match(page.elements.usersBody.innerHTML, /Somchai/);
  assert.match(page.elements.usersBody.innerHTML, /ปิดใช้งาน/);
  assert.equal(page.errors.length, 0);
});
