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
  for (const id of ['totalBills', 'totalRevenue', 'monthBills', 'avgRevenue', 'invoicesBody', 'rankingList', 'menuToggle', 'invoiceSearch', 'invoiceStatusFilter', 'invoicePaymentFilter', 'invoiceDetailTitle', 'invoiceDetailSummary', 'invoiceDetailItems']) {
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

test('cancelling an invoice posts the action chosen for each item', async () => {
  let request;
  const page = createPage(async (url, options) => {
    request = { url, options };
    return { ok: true, json: async () => ({ message: 'Invoice cancelled' }) };
  });
  const items = [{ id: '7', action: 'dispose' }, { id: '8', action: 'return' }];
  await page.context.requestInvoiceCancel(15, items);
  assert.equal(request.url, '/api/invoices/15/cancel');
  assert.equal(request.options.method, 'POST');
  assert.deepEqual(JSON.parse(request.options.body), { items });
});

test('invoice detail collects items from every page', async () => {
  const requested = [];
  const page = createPage(async url => {
    requested.push(url);
    const pageNumber = Number(new URL(url, 'http://x').searchParams.get('page'));
    return {
      ok: true,
      json: async () => ({
        id: 15,
        invoice_number: 'INV-0015',
        items: [{ product_name: `item-${pageNumber}` }],
        itemsPagination: { page: pageNumber, pageSize: 1, totalPages: 2 },
      }),
    };
  });
  const detail = await page.context.fetchInvoiceDetail(15);
  assert.deepEqual(requested, ['/api/invoices/15?page=1', '/api/invoices/15?page=2']);
  assert.deepEqual(Array.from(detail.items, item => item.product_name), ['item-1', 'item-2']);
});

test('invoice detail displays a readable payment method', () => {
  const page = createPage(async () => ({}));
  const invoice = {
    id: 15,
    invoice_number: 'INV-0015',
    status: 'completed',
    total_amount: 250,
    items: [],
  };

  for (const [paymentMethod, label] of [['cash', 'เงินสด'], ['transfer', 'โอนเงิน'], ['card', 'บัตร']]) {
    page.context.renderInvoiceDetail({ ...invoice, payment_method: paymentMethod });
    assert.match(page.elements.invoiceDetailSummary.innerHTML, new RegExp(`<dt>วิธีชำระ</dt><dd>${label}</dd>`));
  }
});

test('cancelling an already cancelled invoice reports a clear message', async () => {
  const page = createPage(async () => ({ ok: false, status: 409 }));
  await assert.rejects(page.context.requestInvoiceCancel(15, true), { message: 'บิลนี้ถูกยกเลิกแล้ว' });
});

test('invoice search and filters are sent to the paginated API', async () => {
  const requested = [];
  const page = createPage(async () => ({}));
  page.elements.invoiceSearch.value = 'INV-2026 01';
  page.elements.invoiceStatusFilter.value = 'cancelled';
  page.elements.invoicePaymentFilter.value = 'card';
  page.context.fetchAllPages = async url => {
    requested.push(url);
    return [];
  };
  page.context.renderPaginated = (bodyId, invoices, render) => render(invoices);

  await page.context.loadData();
  assert.deepEqual(requested, ['/api/invoices?search=INV-2026%2001&status=cancelled&payment_method=card']);
  assert.equal(page.errors.length, 0);
});
