const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'lot-management.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function createPage(fetch) {
  const elements = {};
  for (const id of ['filterStatus', 'statusBadge', 'writeoffLotInfo', 'writeoffOtherReasonField',
    'writeoffFormError', 'writeoffLotDialog', 'submitWriteoffButton']) {
    elements[id] = {
      value: '',
      textContent: '',
      className: '',
      hidden: false,
      disabled: false,
      addEventListener() {},
      showModal() { this.open = true; },
      close() { this.open = false; },
    };
  }
  const formElements = {
    reason: { value: '' },
    notes: { value: '', required: false },
  };
  const form = elements.writeoffLotForm = {
    elements: formElements,
    reset() {
      formElements.reason.value = '';
      formElements.notes.value = '';
    },
    reportValidity() { return true; },
  };
  const context = {
    document: {
      getElementById: id => elements[id],
      addEventListener() {},
    },
    fetch,
    console: { error() {} },
    setTimeout,
    clearTimeout,
  };
  vm.createContext(context);
  vm.runInContext(script, context);
  context.refreshLots = async () => {};
  return { context, elements, form, formElements };
}

test('choosing other reveals a required reason field and submits the write-off', async () => {
  const calls = [];
  const page = createPage(async (url, options) => {
    calls.push({ url, options });
    return {
      ok: true,
      status: 201,
      json: async () => ({ writeoff_code: 'WO-1', quantity: 6, status: 'pending' }),
    };
  });
  vm.runInContext('lotById', page.context).set('9', {
    id: 9, lot_code: 'LOT-9', product_name: 'นม', quantity: 6,
  });

  page.context.openWriteoffLotDialog('9');
  assert.equal(page.elements.writeoffLotDialog.open, true);
  assert.match(page.elements.writeoffLotInfo.textContent, /จำนวน 6/);

  page.formElements.reason.value = 'other';
  page.context.updateWriteoffReasonFields();
  assert.equal(page.elements.writeoffOtherReasonField.hidden, false);
  assert.equal(page.formElements.notes.required, true);
  page.formElements.notes.value = 'บรรจุภัณฑ์เสียหาย';

  await page.context.submitLotWriteoff({
    preventDefault() {},
    currentTarget: page.form,
  });
  assert.equal(calls[0].url, '/api/writeoffs');
  assert.equal(calls[0].options.method, 'POST');
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    lot_id: 9, reason: 'other', notes: 'บรรจุภัณฑ์เสียหาย',
  });
  assert.equal(page.elements.writeoffLotDialog.open, false);
});

test('empty lots cannot be submitted for write-off', () => {
  const page = createPage(async () => {
    throw new Error('Should not call the API');
  });
  vm.runInContext('lotById', page.context).set('10', {
    id: 10, lot_code: 'LOT-10', product_name: 'น้ำ', quantity: 0,
  });

  page.context.openWriteoffLotDialog('10');
  assert.equal(page.elements.writeoffLotDialog.open, undefined);
  assert.match(page.elements.statusBadge.textContent, /ไม่มีจำนวนคงเหลือ/);
});
