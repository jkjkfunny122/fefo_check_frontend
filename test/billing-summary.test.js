const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'public', 'billing-system.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const summaryIds = ['todaySales', 'monthSales', 'billsToday', 'paidStatus', 'avgBill', 'maxBill', 'minBill', 'successRate'];

function createPage(fetch) {
  const elements = {};
  for (const id of [...summaryIds, 'paymentsBody', 'menuToggle']) {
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

test('billing totals are rendered from the summary API', async () => {
  const page = createPage(async url => {
    assert.equal(url, '/api/invoices/summary');
    return {
      ok: true,
      json: async () => ({
        todaySales: 1200, monthSales: 35000, billsToday: 4, paidCount: 9, totalCount: 10,
        avgBill: 350, maxBill: 900, minBill: 50,
      }),
    };
  });
  await page.context.loadSummary();
  assert.equal(page.elements.billsToday.textContent, 4);
  assert.equal(page.elements.paidStatus.textContent, '9 / 10');
  assert.equal(page.elements.successRate.textContent, '90.0%');
  assert.match(page.elements.todaySales.textContent, /1,200/);
  assert.equal(page.errors.length, 0);
});

test('billing totals show a failure message when the summary API fails', async () => {
  const page = createPage(async () => ({ ok: false, status: 500 }));
  await page.context.loadSummary();
  for (const id of ['todaySales', 'monthSales', 'billsToday', 'paidStatus', 'avgBill', 'maxBill', 'minBill', 'successRate']) {
    assert.equal(page.elements[id].textContent, 'โหลดไม่สำเร็จ');
  }
  assert.equal(page.errors.length, 1);
});
