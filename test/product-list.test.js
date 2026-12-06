const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'product-list.html'), 'utf8');
const responsiveCss = fs.readFileSync(path.join(__dirname, '..', 'public', 'asset', 'css', 'responsive-tables.css'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function createPage(fetch) {
  const elements = {};
  for (const id of ['productsBody', 'categoryGrid', 'searchInput', 'menuToggle',
    'previousPage', 'nextPage', 'pageInfo', 'productsBodyPagination',
    'addProductButton', 'productForm', 'productSaveButton', 'productDialog', 'productDialogTitle',
    'productFormError', 'deleteDialog', 'deleteMessage', 'confirmDeleteButton', 'statusBadge',
    'statusFilter', 'statusField']) {
    elements[id] = {
      innerHTML: '',
      textContent: '',
      hidden: false,
      disabled: false,
      open: false,
      value: '',
      elements: {
        product_code: { value: '' }, product_name: { value: '' }, unit_price: { value: '' },
        unit: { value: '' }, description: { value: '' }, is_active: { value: '' },
      },
      reset() {},
      showModal() { this.open = true; },
      close() { this.open = false; },
      reportValidity() { return true; },
      addEventListener(event, handler) { this[event] = handler; },
    };
  }
  const errors = [];
  const timers = new Map();
  let nextTimer = 0;
  const context = {
    document: {
      getElementById: (id) => elements[id],
      addEventListener() {},
      querySelectorAll: () => [],
    },
    fetch,
    URLSearchParams,
    setTimeout: (callback) => { const id = ++nextTimer; timers.set(id, callback); return id; },
    clearTimeout: (id) => timers.delete(id),
    console: { error: (...args) => errors.push(args) },
  };
  vm.createContext(context);
  vm.runInContext(script, context);
  return { context, elements, errors, timers };
}

function response(data, page, totalItems, totalProducts) {
  return {
    ok: true,
    json: async () => ({
      data,
      pagination: { page, pageSize: 10, totalItems, totalPages: Math.ceil(totalItems / 10) },
      totalProducts,
    }),
  };
}

test('uses API totals, searches the API and requests the selected result page', async () => {
  const calls = [];
  const page = createPage(async (url) => {
    calls.push(url);
    const params = new URL(url, 'http://localhost').searchParams;
    const currentPage = Number(params.get('page'));
    const search = params.get('search');
    return response([{
      product_code: search || 'A', product_name: 'Milk',
      unit_price: currentPage === 1 ? '45.50' : 0,
    }], currentPage, search ? 12 : 23, 23);
  });
  await page.context.loadData();
  assert.match(page.elements.productsBody.innerHTML, /฿45\.50/);
  assert.match(page.elements.categoryGrid.innerHTML, />23</);
  assert.match(page.elements.pageInfo.textContent, /1 \/ 3 \(23 รายการ\)/);

  page.elements.searchInput.input({ target: { value: ' นม &  ' } });
  await [...page.timers.values()][0]();
  assert.equal(new URL(calls[1], 'http://localhost').searchParams.get('search'), 'นม &');
  assert.match(page.elements.categoryGrid.innerHTML, />23</);
  assert.match(page.elements.pageInfo.textContent, /1 \/ 2 \(12 รายการ\)/);
  await page.elements.nextPage.click();
  assert.equal(new URL(calls[2], 'http://localhost').searchParams.get('page'), '2');
  assert.equal(new URL(calls[2], 'http://localhost').searchParams.get('search'), 'นม &');
  assert.match(page.elements.productsBody.innerHTML, /฿0\.00/);
  assert.equal(page.errors.length, 0);
});

test('product rows include labels and switch to cards on narrow screens', () => {
  const page = createPage(async () => {});
  page.context.renderProductPage([{
    id: 1,
    product_code: 'P001',
    product_name: 'นม',
    unit: 'ขวด',
    unit_price: 25,
    description: 'นมสด',
    is_active: 1,
  }]);

  assert.match(page.elements.productsBody.innerHTML, /data-label="ชื่อสินค้า">นม/);
  assert.match(page.elements.productsBody.innerHTML, /data-label="จัดการ"/);
  assert.match(responsiveCss, /@media\s*\(max-width:\s*600px\)/);
  assert.match(responsiveCss, /\.table-container table tbody tr\s*\{\s*display:\s*block/);
  assert.match(responsiveCss, /\.table-container table tbody td::before\s*\{\s*content:\s*attr\(data-label\)/);
  assert.match(responsiveCss, /tbody td\[data-label="จัดการ"\]\s*\{\s*display:\s*flex/);
  assert.match(responsiveCss, /tbody td\[data-label="จัดการ"\]::before\s*\{\s*content:\s*none/);
  assert.match(responsiveCss, /tbody td\[data-label="จัดการ"\] button\s*\{\s*flex:\s*1 1 0/);
});

test('ignores stale requests after the search changes', async () => {
  let resolveFirst;
  const page = createPage(() => new Promise(resolve => { resolveFirst = resolve; }));
  const first = page.context.loadData();
  page.elements.searchInput.input({ target: { value: 'new' } });
  resolveFirst(response([{ product_name: 'old', unit_price: '1' }], 1, 1, 1));
  await first;
  assert.doesNotMatch(page.elements.productsBody.innerHTML, /old/);
  assert.match(page.elements.productsBody.innerHTML, /กำลังโหลด/);
});

test('reports invalid prices instead of showing zero or leaving a loading state', async () => {
  const page = createPage(async () => response([{ unit_price: 'invalid' }], 1, 1, 1));
  await page.context.loadData();
  assert.match(page.elements.productsBody.innerHTML, /เกิดข้อผิดพลาด/);
  assert.match(page.elements.categoryGrid.textContent, /เกิดข้อผิดพลาด/);
  assert.equal(page.errors.length, 1);
});

test('creates a product through the API and reloads the current page', async () => {
  const calls = [];
  const page = createPage(async (url, options = {}) => {
    calls.push({ url, method: options.method || 'GET', body: options.body });
    if (options.method === 'POST') return { ok: true, status: 201, json: async () => ({}) };
    return response([{ id: 1, product_code: 'P000', product_name: 'เดิม', unit_price: '5' }], 1, 1, 1);
  });
  await page.context.loadData();
  page.elements.addProductButton.click();
  assert.equal(page.elements.productDialog.open, true);

  const form = page.elements.productForm;
  form.elements.product_code.value = 'P001';
  form.elements.product_name.value = 'นม';
  form.elements.unit_price.value = '10';
  await form.submit({ preventDefault() {}, currentTarget: form });

  const post = calls.find(call => call.method === 'POST');
  assert.equal(post.url, '/api/products');
  assert.deepEqual(JSON.parse(post.body), { product_name: 'นม', unit_price: '10', unit: '', description: '', product_code: 'P001' });
  assert.equal(calls.at(-1).method, 'GET');
  assert.equal(page.elements.productDialog.open, false);
  assert.equal(page.elements.statusBadge.hidden, false);
  assert.equal(page.elements.statusBadge.textContent, 'เพิ่มสินค้าเรียบร้อย');
});

test('deletes a product after confirmation and shows API failures in the dialog', async () => {
  const page = createPage(async (url, options = {}) => {
    if (options.method === 'DELETE') return { ok: false, status: 500 };
    return response([{ id: 7, product_name: 'นม', unit_price: '10' }], 1, 1, 1);
  });
  await page.context.loadData();
  page.elements.productsBody.click({ target: { closest: () => ({ dataset: { action: 'delete', id: '7' } }) } });
  assert.equal(page.elements.deleteDialog.open, true);
  assert.match(page.elements.deleteMessage.textContent, /นม/);

  await page.elements.confirmDeleteButton.click();
  assert.match(page.elements.deleteMessage.textContent, /ลบไม่สำเร็จ/);
  assert.equal(page.elements.deleteDialog.open, true);
  assert.match(page.elements.statusBadge.className, /error/);
});

test('status filter requests the selected status from the API', async () => {
  const calls = [];
  const page = createPage(async (url) => {
    calls.push(url);
    return response([], 1, 0, 5);
  });
  await page.context.loadData();
  assert.equal(new URL(calls[0], 'http://localhost').searchParams.get('status'), 'active');

  await page.elements.statusFilter.change({ target: { value: 'inactive' } });
  assert.equal(new URL(calls[1], 'http://localhost').searchParams.get('status'), 'inactive');
  assert.equal(new URL(calls[1], 'http://localhost').searchParams.get('page'), '1');
});

test('editing a product sends its status and hides the status field on create', async () => {
  const calls = [];
  const page = createPage(async (url, options = {}) => {
    calls.push({ url, method: options.method || 'GET', body: options.body });
    if (options.method === 'PUT') return { ok: true, status: 200, json: async () => ({}) };
    return response([{ id: 3, product_code: 'P003', product_name: 'นม', unit_price: '10', is_active: 1 }], 1, 1, 1);
  });
  await page.context.loadData();
  page.elements.productsBody.click({ target: { closest: () => ({ dataset: { action: 'edit', id: '3' } }) } });
  assert.equal(page.elements.statusField.hidden, false);
  assert.equal(page.elements.productForm.elements.is_active.value, 'true');

  page.elements.productForm.elements.is_active.value = 'false';
  await page.elements.productForm.submit({ preventDefault() {}, currentTarget: page.elements.productForm });

  const put = calls.find(call => call.method === 'PUT');
  assert.equal(put.url, '/api/products/3');
  assert.equal(JSON.parse(put.body).is_active, false);

  page.elements.addProductButton.click();
  assert.equal(page.elements.statusField.hidden, true);
  assert.equal(page.elements.productForm.elements.is_active.value, 'true');
});

