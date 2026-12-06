const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'lot-management.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function createPage(fetch, popupBlocked = false) {
  const elements = {};
  const ids = [
    'normalCount', 'expiringCount', 'expiredCount', 'totalCount', 'lotsBody', 'filterStatus',
    'statusBadge', 'labelWidth', 'labelHeight', 'labelCount', 'labelLayoutInfo',
    'confirmPrintLabelButton', 'printLabelInfo', 'labelPreviewImage', 'printLabelDialog',
  ];
  for (const id of ids) {
    elements[id] = {
      value: '',
      textContent: '',
      innerHTML: '',
      className: '',
      src: '',
      hidden: false,
      disabled: false,
      addEventListener() {},
      reportValidity() { return true; },
      showModal() { this.open = true; },
      close() { this.open = false; },
    };
  }
  const written = [];
  const printWindow = {
    document: {
      write: htmlContent => written.push(htmlContent),
      close() {},
    },
    close() {},
  };
  const context = {
    document: {
      getElementById: id => elements[id],
      addEventListener() {},
    },
    fetch,
    window: { open: () => popupBlocked ? null : printWindow },
    console: { error() {} },
    setTimeout,
    clearTimeout,
  };
  vm.createContext(context);
  vm.runInContext(script, context);
  return { context, elements, written };
}

function jsonResponse(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

test('label dialog loads saved dimensions from the API and saves changes before printing', async () => {
  const calls = [];
  const page = createPage(async (url, options = {}) => {
    calls.push({ url, options });
    if (options.method === 'PUT') {
      return jsonResponse({ product_id: 17, width_mm: 35, height_mm: 20, is_custom: true });
    }
    return jsonResponse({ product_id: 17, width_mm: 25, height_mm: 18, is_custom: true });
  });
  vm.runInContext('lotById', page.context).set('4', {
    id: 4, product_id: 17, lot_code: 'LOT-1', barcode: 'LOT-1',
    product_name: 'สินค้า', expiry_day: '2030-01-01',
  });

  await page.context.openPrintLabelDialog('4');
  assert.equal(calls[0].url, '/api/products/17/label-size');
  assert.equal(page.elements.labelWidth.value, 25);
  assert.equal(page.elements.labelHeight.value, 18);
  assert.equal(page.elements.printLabelDialog.open, true);

  page.elements.labelWidth.value = '35';
  page.elements.labelHeight.value = '20';
  await page.context.printLabel();

  assert.equal(calls[1].url, '/api/products/17/label-size');
  assert.equal(calls[1].options.method, 'PUT');
  assert.deepEqual(JSON.parse(calls[1].options.body), { width_mm: 35, height_mm: 20 });
  assert.match(page.written[0], /35mm/);
  assert.equal(page.elements.printLabelDialog.open, false);
});

test('label size is saved even when the browser blocks the print popup', async () => {
  const calls = [];
  const page = createPage(async (url, options = {}) => {
    calls.push({ url, options });
    if (options.method === 'PUT') {
      return jsonResponse({ product_id: 17, width_mm: 35, height_mm: 20, is_custom: true });
    }
    return jsonResponse({ product_id: 17, width_mm: 50, height_mm: 30, is_custom: false });
  }, true);
  vm.runInContext('lotById', page.context).set('4', {
    id: 4, product_id: 17, lot_code: 'LOT-1', barcode: 'LOT-1',
    product_name: 'สินค้า', expiry_day: '2030-01-01',
  });

  await page.context.openPrintLabelDialog('4');
  page.elements.labelWidth.value = '35';
  page.elements.labelHeight.value = '20';
  await page.context.printLabel();

  assert.equal(calls[1].options.method, 'PUT');
  assert.match(page.elements.statusBadge.textContent, /บันทึกขนาดแล้ว/);
});
