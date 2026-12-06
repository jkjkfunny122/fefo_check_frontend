const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function createPage(products, lots, failingEndpoint) {
  const elements = {};
  const ids = ['totalProducts', 'productsChange', 'totalLots', 'lotsChange',
    'expiringLots', 'expiringChange', 'totalValue', 'valueChange'];
  for (const id of ids) elements[id] = { textContent: '' };
  const errors = [];
  const context = {
    document: {
      getElementById: (id) => elements[id] || null,
      addEventListener() {},
    },
    fetchAllPages: async (url) => {
      if (url === failingEndpoint) throw new Error('API error');
      return url === '/api/products' ? products : lots;
    },
    console: { error: (...args) => errors.push(args) },
  };
  vm.createContext(context);
  vm.runInContext(script, context);
  return { context, elements, errors };
}

function day(offset) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  return date.toISOString();
}

test('dashboard details reflect API data including expiry boundaries and empty lots', async () => {
  const { context, elements, errors } = createPage(
    [{ id: 1, unit_price: '45.50' }, { id: 2, unit_price: '10.00' }],
    [
      { product_id: 1, quantity: 3, expiry_date: day(-1) },
      { product_id: 1, quantity: 2, expiry_date: day(0) },
      { product_id: 1, quantity: 1, expiry_date: day(3) },
      { product_id: 2, quantity: 0, expiry_date: day(1) },
      { product_id: 2, quantity: 4, expiry_date: day(4) },
    ]
  );
  await context.loadDashboardData();
  assert.equal(elements.totalProducts.textContent, 2);
  assert.equal(elements.productsChange.textContent, 'มีจำนวนคงเหลือ 2 รายการ');
  assert.equal(elements.totalLots.textContent, 5);
  assert.equal(elements.lotsChange.textContent, 'มีจำนวนคงเหลือ 4 Lot');
  assert.equal(elements.expiringLots.textContent, 2);
  assert.equal(elements.expiringChange.textContent, 'หมดอายุแล้ว 1 Lot ที่มีจำนวนคงเหลือ');
  assert.equal(elements.totalValue.textContent, new Intl.NumberFormat('th-TH', {
    style: 'currency', currency: 'THB', minimumFractionDigits: 0,
  }).format(55.5));
  assert.equal(elements.valueChange.textContent, 'รวมราคาต่อหน่วยของสินค้า 2 รายการ');
  assert.equal(errors.length, 0);
});

test('empty API data produces zero counts', async () => {
  const { context, elements } = createPage([], []);
  await context.loadDashboardData();
  assert.equal(elements.totalProducts.textContent, 0);
  assert.equal(elements.lotsChange.textContent, 'มีจำนวนคงเหลือ 0 Lot');
  assert.equal(elements.expiringChange.textContent, 'หมดอายุแล้ว 0 Lot ที่มีจำนวนคงเหลือ');
});

test('API errors are shown in values and details', async () => {
  const { context, elements, errors } = createPage([], [], '/api/lots');
  await context.loadDashboardData();
  assert.equal(elements.totalLots.textContent, 'ข้อผิดพลาด');
  assert.equal(elements.lotsChange.textContent, 'ไม่สามารถโหลดข้อมูลจาก API');
  assert.equal(errors.length, 1);
});
