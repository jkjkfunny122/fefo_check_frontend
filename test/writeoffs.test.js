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
  for (const id of ['totalWriteoffs', 'totalQty', 'pendingApproval', 'approvedCount', 'reasonGrid', 'writeoffsBody', 'filterStatus', 'searchWriteoffs', 'menuToggle', 'returnStockDialog', 'confirmReturnStockButton', 'approveWriteoffDialog', 'approveWriteoffMessage', 'approveWriteoffError', 'confirmApproveWriteoffButton', 'statusBadge']) {
    elements[id] = {
      textContent: '', innerHTML: '', className: '', hidden: false, disabled: false,
      addEventListener(event, handler) { this[event] = handler; },
      showModal() { this.open = true; },
      close() { this.open = false; },
    };
  }
  const errors = [];
  const timers = new Map();
  let nextTimer = 0;
  const context = {
    document: { getElementById: id => elements[id], addEventListener() {}, querySelectorAll: () => [] },
    fetch,
    console: { error: (...args) => errors.push(args) },
    setTimeout: callback => { const id = ++nextTimer; timers.set(id, callback); return id; },
    clearTimeout: id => timers.delete(id),
  };
  vm.createContext(context);
  vm.runInContext(script, context);
  return { context, elements, errors, timers };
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

test('write-off search is sent to the API together with the selected status', async () => {
  const requested = [];
  let finishRequest;
  const requestFinished = new Promise(resolve => { finishRequest = resolve; });
  const page = createPage(async () => {});
  page.context.fetchAllPages = async url => { requested.push(url); finishRequest(); return []; };
  page.context.renderPaginated = () => {};
  vm.runInContext("currentStatus = 'pending'", page.context);

  page.elements.searchWriteoffs.input({ target: { value: ' Milk & ' } });
  assert.equal(page.timers.size, 1);
  [...page.timers.values()][0]();
  await requestFinished;
  assert.deepEqual(requested, ['/api/writeoffs?status=pending&search=Milk%20%26']);
});

test('pending write-offs open a confirmation modal and approve through the API', async () => {
  const calls = [];
  const page = createPage(async (url, options = {}) => {
    calls.push({ url, options });
    return { ok: true, status: 200, json: async () => ({ message: 'Write-off approved' }) };
  });
  vm.runInContext('writeoffById', page.context).set('12', {
    id: 12, writeoff_code: 'WO-12', product_name: 'นม', quantity: 3, status: 'pending',
  });
  page.context.openApproveWriteoffDialog('12');
  assert.equal(page.elements.approveWriteoffDialog.open, true);
  assert.match(page.elements.approveWriteoffMessage.textContent, /WO-12.*จำนวน 3/);

  page.context.loadData = async () => {};
  page.context.loadSummary = async () => {};
  await page.context.confirmApproveWriteoff();
  assert.equal(calls[0].url, '/api/writeoffs/12/approve');
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(page.elements.approveWriteoffDialog.open, false);
  assert.match(page.elements.statusBadge.textContent, /หักสต็อกแล้ว/);
});

test('cashiers do not see or open the return-stock action', async () => {
  const page = createPage(async url => {
    assert.equal(url, '/api/auth/me');
    return { ok: true, json: async () => ({ user: { role: 'cashier' } }) };
  });
  await page.context.loadReturnStockPermission();
  page.context.renderWriteoffPage([{ id: 8, status: 'approved', quantity: 2 }]);

  assert.match(page.elements.writeoffsBody.innerHTML, /ไม่มีสิทธิ์/);
  assert.doesNotMatch(page.elements.writeoffsBody.innerHTML, /data-return-id/);
  page.context.openReturnStockDialog(8);
  assert.notEqual(page.elements.returnStockDialog.open, true);
});

test('stockers can use the return-stock action', async () => {
  const page = createPage(async url => {
    assert.equal(url, '/api/auth/me');
    return { ok: true, json: async () => ({ user: { role: 'stocker' } }) };
  });
  await page.context.loadReturnStockPermission();
  page.context.renderWriteoffPage([{ id: 9, status: 'approved', quantity: 3 }]);

  assert.match(page.elements.writeoffsBody.innerHTML, /data-return-id="9"/);
  assert.doesNotMatch(page.elements.writeoffsBody.innerHTML, /ไม่มีสิทธิ์/);
});
