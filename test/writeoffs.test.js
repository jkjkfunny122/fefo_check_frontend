const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'public', 'write-offs.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function createPage(fetch) {
  const elements = {};
  for (const id of ['totalWriteoffs', 'totalQty', 'pendingApproval', 'approvedCount', 'reasonGrid', 'writeoffsBody', 'filterStatus', 'menuToggle', 'returnStockDialog', 'confirmReturnStockButton']) {
    elements[id] = { textContent: '', innerHTML: '', addEventListener() {} };
  }
  const errors = [];
  const context = {
    document: { getElementById: id => elements[id], addEventListener() {}, querySelectorAll: () => [] },
    fetch,
    console: { error: (...args) => errors.push(args) },
  };
  vm.createContext(context);
  vm.runInContext(script, context);
  return { context, elements, errors };
}

test('write-off cards and reasons are rendered from the summary API', async () => {
  const page = createPage(async url => {
    assert.equal(url, '/api/writeoffs/summary');
    return {
      ok: true,
      json: async () => ({
        totalCount: 5,
        totalQuantity: 42,
        pendingCount: 2,
        approvedCount: 2,
        reasons: [{ reason: 'expired', count: 3 }, { reason: 'damaged', count: 2 }],
      }),
    };
  });
  await page.context.loadSummary();
  assert.equal(page.elements.totalWriteoffs.textContent, 5);
  assert.equal(page.elements.totalQty.textContent, 42);
  assert.equal(page.elements.pendingApproval.textContent, 2);
  assert.equal(page.elements.approvedCount.textContent, 2);
  assert.match(page.elements.reasonGrid.innerHTML, /expired[\s\S]*<div class="reason-count">3<\/div>/);
  assert.equal(page.errors.length, 0);
});

test('status filter requests filtered write-offs from the API', async () => {
  const requested = [];
  const page = createPage(async url => {
    requested.push(url);
    return {
      ok: true,
      json: async () => ({
        data: [{ writeoff_code: 'WO-1', product_name: 'Milk', quantity: 2, reason: 'expired', user_name: 'Somchai', created_at: '2026-01-01', status: 'pending' }],
        pagination: { page: 1, pageSize: 10, totalItems: 1, totalPages: 1 },
      }),
    };
  });
  vm.runInContext(fs.readFileSync(path.join(root, 'public', 'asset', 'js', 'pagination.js'), 'utf8'), page.context);
  page.elements.writeoffsBody.closest = () => ({ parentElement: { insertAdjacentElement() {} } });
  page.context.document.createElement = () => ({ querySelectorAll: () => [{}, {}], querySelector: () => ({}), setAttribute() {} });

  await page.context.loadData('pending');
  assert.deepEqual(requested, ['/api/writeoffs?status=pending&page=1']);
  assert.match(page.elements.writeoffsBody.innerHTML, /Somchai/);
  assert.match(page.elements.writeoffsBody.innerHTML, /รอการอนุมัติ/);
  assert.equal(page.errors.length, 0);
});
