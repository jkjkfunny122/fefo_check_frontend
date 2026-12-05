const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'public', 'sales-invoices.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function createPage(fetch) {
  const elements = {};
  for (const id of ['totalBills', 'totalRevenue', 'monthBills', 'avgRevenue', 'invoicesBody', 'rankingList', 'menuToggle']) {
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

test('sales stat cards are rendered from the summary API', async () => {
  const page = createPage(async url => {
    assert.equal(url, '/api/invoices/summary');
    return {
      ok: true,
      json: async () => ({ totalCount: 12, totalSales: 4500, monthBills: 7, avgBill: 375 }),
    };
  });
  await page.context.loadSummary();
  assert.equal(page.elements.totalBills.textContent, 12);
  assert.equal(page.elements.monthBills.textContent, 7);
  assert.match(page.elements.totalRevenue.textContent, /4,500/);
  assert.match(page.elements.avgRevenue.textContent, /375/);
  assert.equal(page.errors.length, 0);
});

test('seller ranking is rendered from the ranking API', async () => {
  const page = createPage(async url => {
    assert.equal(url, '/api/invoices/sellers/ranking');
    return {
      ok: true,
      json: async () => [{ sellerName: 'Alice', billCount: 2, totalAmount: 900, averagePerBill: 450 }],
    };
  });
  await page.context.loadRanking();
  assert.match(page.elements.rankingList.innerHTML, /Alice/);
  assert.match(page.elements.rankingList.innerHTML, /450 ต่อบิล/);
  assert.match(page.elements.rankingList.innerHTML, /฿900/);
});
