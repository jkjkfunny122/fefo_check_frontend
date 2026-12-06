const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'public', 'stock-movements.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function createPage(fetch) {
  const elements = {};
  for (const id of ['totalMovements', 'inCount', 'outCount', 'adjustCount', 'inQty', 'outQty', 'adjustQty', 'movementsBody', 'filterType', 'searchMovements', 'menuToggle']) {
    elements[id] = { textContent: '', innerHTML: '', addEventListener(event, handler) { this[event] = handler; } };
  }
  const errors = [];
  const timers = new Map();
  let nextTimer = 0;
  const context = {
    document: { getElementById: id => elements[id], addEventListener() {} },
    fetch,
    console: { error: (...args) => errors.push(args) },
    setTimeout: callback => { const id = ++nextTimer; timers.set(id, callback); return id; },
    clearTimeout: id => timers.delete(id),
  };
  vm.createContext(context);
  vm.runInContext(script, context);
  return { context, elements, errors, timers };
}

test('movement cards are rendered from the summary API', async () => {
  const page = createPage(async url => {
    assert.equal(url, '/api/stock-movements/summary');
    return {
      ok: true,
      json: async () => ({ totalCount: 9, inCount: 3, outCount: 4, adjustCount: 2, inQty: 30, outQty: 12, adjustQty: 5 }),
    };
  });
  await page.context.loadSummary();
  assert.equal(page.elements.totalMovements.textContent, 9);
  assert.equal(page.elements.outCount.textContent, 4);
  assert.equal(page.elements.inQty.textContent, 30);
  assert.equal(page.elements.adjustQty.textContent, 5);
  assert.equal(page.errors.length, 0);
});

test('type filter requests filtered movements from the API and labels by category', async () => {
  const requested = [];
  const page = createPage(async url => {
    requested.push(url);
    return {
      ok: true,
      json: async () => ({
        data: [{ id: 7, category: 'out', product_name: 'Milk', lot_code: 'L1', quantity: 2, user_name: 'Somchai', created_at: '2026-01-01' }],
        pagination: { page: 1, pageSize: 10, totalItems: 1, totalPages: 1 },
      }),
    };
  });
  vm.runInContext(fs.readFileSync(path.join(root, 'public', 'asset', 'js', 'pagination.js'), 'utf8'), page.context);
  page.elements.movementsBody.closest = () => ({ parentElement: { insertAdjacentElement() {} } });
  page.context.document.createElement = () => ({ querySelectorAll: () => [{}, {}], querySelector: () => ({}), setAttribute() {} });

  await page.context.loadData('out');
  assert.deepEqual(requested, ['/api/stock-movements?type=out&page=1']);
  assert.match(page.elements.movementsBody.innerHTML, /ส่งออก/);
  assert.match(page.elements.movementsBody.innerHTML, /Somchai/);
  assert.equal(page.errors.length, 0);
});

test('movement search is sent to the API together with the selected type', async () => {
  const requested = [];
  let finishRequest;
  const requestFinished = new Promise(resolve => { finishRequest = resolve; });
  const page = createPage(async () => {});
  page.context.fetchAllPages = async url => { requested.push(url); finishRequest(); return []; };
  page.context.renderPaginated = () => {};
  vm.runInContext("currentType = 'out'", page.context);

  page.elements.searchMovements.input({ target: { value: ' Milk & ' } });
  assert.equal(page.timers.size, 1);
  [...page.timers.values()][0]();
  await requestFinished;
  assert.deepEqual(requested, ['/api/stock-movements?type=out&search=Milk%20%26']);
});
