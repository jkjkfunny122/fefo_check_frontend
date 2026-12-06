const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'public', 'lot-management.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function createPage(fetch) {
  const elements = {};
  for (const id of ['normalCount', 'expiringCount', 'expiredCount', 'totalCount', 'lotsBody', 'filterStatus', 'filterLotStatus', 'searchLots', 'menuToggle']) {
    elements[id] = { textContent: '', innerHTML: '', value: '', addEventListener() {} };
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

test('status cards use the summary API rather than the displayed lot count', async () => {
  const page = createPage(async url => {
    assert.equal(url, '/api/lots/summary/by-status');
    return { ok: true, json: async () => ({ normal: 11, expiring: 3, expired: 2, total: 16 }) };
  });
  await page.context.loadStatusCounts();
  assert.equal(page.elements.normalCount.textContent, 11);
  assert.equal(page.elements.expiringCount.textContent, 3);
  assert.equal(page.elements.expiredCount.textContent, 2);
  assert.equal(page.elements.totalCount.textContent, 16);
  assert.equal(page.errors.length, 0);
});

test('expiry status boundaries match the API calculation', () => {
  const { context } = createPage();
  assert.equal(context.getLotStatus({ days_until_expiry: -1 }), 'expired');
  assert.equal(context.getLotStatus({ days_until_expiry: 0 }), 'expiring');
  assert.equal(context.getLotStatus({ days_until_expiry: 3 }), 'expiring');
  assert.equal(context.getLotStatus({ days_until_expiry: 4 }), 'normal');
});

test('status filter requests filtered lots from the API', async () => {
  const requested = [];
  const page = createPage(async url => {
    requested.push(url);
    return {
      ok: true,
      json: async () => ({ data: [], pagination: { page: 1, pageSize: 10, totalItems: 0, totalPages: 1 } }),
    };
  });
  vm.runInContext(fs.readFileSync(path.join(root, 'public', 'asset', 'js', 'pagination.js'), 'utf8'), page.context);
  page.elements.lotsBody.closest = () => ({ parentElement: { insertAdjacentElement() {} } });
  page.context.document.createElement = () => ({ querySelectorAll: () => [{}, {}], querySelector: () => ({}), setAttribute() {} });

  await page.context.loadData('expired');
  assert.deepEqual(requested, ['/api/lots?status=expired&page=1']);
  assert.match(page.elements.lotsBody.innerHTML, /ไม่มีข้อมูล Lot/);
  assert.equal(page.errors.length, 0);
});

test('lot search combines expiry and lot-status filters in the API request', async () => {
  const requested = [];
  const page = createPage(async url => {
    requested.push(url);
    return {
      ok: true,
      json: async () => ({ data: [], pagination: { page: 1, pageSize: 10, totalItems: 0, totalPages: 0 } }),
    };
  });
  vm.runInContext(fs.readFileSync(path.join(root, 'public', 'asset', 'js', 'pagination.js'), 'utf8'), page.context);
  page.elements.searchLots.value = 'milk & tea';
  page.elements.filterStatus.value = 'expiring';
  page.elements.filterLotStatus.value = 'damaged';
  page.elements.lotsBody.closest = () => ({ parentElement: { insertAdjacentElement() {} } });
  page.context.document.createElement = () => ({ querySelectorAll: () => [{}, {}], querySelector: () => ({}), setAttribute() {} });

  await page.context.loadData('expiring');
  assert.deepEqual(requested, ['/api/lots?status=expiring&lot_status=damaged&search=milk%20%26%20tea&page=1']);
  assert.equal(page.errors.length, 0);
});

test('status cards show failures instead of stale data', async () => {
  const page = createPage(async () => ({ ok: false, status: 500 }));
  await page.context.loadStatusCounts();
  for (const id of ['normalCount', 'expiringCount', 'expiredCount', 'totalCount']) {
    assert.equal(page.elements[id].textContent, 'โหลดไม่สำเร็จ');
  }
  assert.equal(page.errors.length, 1);
});
