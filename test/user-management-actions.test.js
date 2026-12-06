const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'user-management.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function createPage(fetch) {
  const elements = {};
  const ids = [
    'totalUsers', 'activeUsers', 'adminCount', 'stockerCount', 'usersBody', 'activityList',
    'filterStatus', 'statusBadge', 'addUserButton', 'userDialog', 'userDialogTitle', 'userForm',
    'passwordRequiredMark', 'passwordHint', 'userStatusField', 'userSaveButton', 'userFormError',
    'deleteUserDialog', 'deleteUserMessage', 'confirmDeleteUserButton',
  ];
  for (const id of ids) {
    const listeners = {};
    elements[id] = {
      value: '',
      textContent: '',
      innerHTML: '',
      className: '',
      hidden: false,
      disabled: false,
      listeners,
      addEventListener(name, callback) { listeners[name] = callback; },
      click(event = {}) { return listeners.click?.(event); },
      showModal() { this.open = true; },
      close() { this.open = false; },
    };
  }
  const formElements = {
    username: { value: '', required: true },
    display_name: { value: '', required: true },
    password: { value: '', required: false },
    role: { value: '' },
    is_active: { value: '' },
  };
  Object.assign(elements.userForm, {
    elements: formElements,
    reset() {
      for (const field of Object.values(formElements)) field.value = '';
    },
    reportValidity() { return true; },
  });
  const context = {
    document: {
      getElementById: id => elements[id],
      addEventListener() {},
      querySelectorAll: () => [],
    },
    fetch,
    console: { error() {} },
    setTimeout,
    clearTimeout,
  };
  vm.createContext(context);
  vm.runInContext(script, context);
  context.renderPaginated = (id, items, render) => render(items);
  context.fetchAllPages = async () => [];
  context.loadSummary = async () => {};
  context.loadRecent = async () => {};
  context.initUserActions();
  return { context, elements, formElements };
}

function response(body = {}, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

test('adding a user opens a modal and submits the form to the API', async () => {
  const calls = [];
  const page = createPage(async (url, options = {}) => {
    calls.push({ url, options });
    return response({ id: 8 });
  });
  page.elements.addUserButton.click();
  assert.equal(page.elements.userDialog.open, true);
  assert.equal(page.formElements.password.required, true);

  Object.assign(page.formElements.username, { value: 'newuser' });
  Object.assign(page.formElements.display_name, { value: 'New User' });
  Object.assign(page.formElements.password, { value: 'secure-pass' });
  page.formElements.role.value = 'cashier';
  await page.elements.userForm.listeners.submit({
    preventDefault() {},
    currentTarget: page.elements.userForm,
  });

  assert.equal(calls[0].url, '/api/users');
  assert.equal(calls[0].options.method, 'POST');
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    username: 'newuser',
    display_name: 'New User',
    role: 'cashier',
    password: 'secure-pass',
  });
  assert.equal(page.elements.userDialog.open, false);
});

test('editing a user opens the modal and leaves the password unchanged when blank', async () => {
  const calls = [];
  const page = createPage(async (url, options = {}) => {
    calls.push({ url, options });
    return response({ id: 2 });
  });
  vm.runInContext('userById', page.context).set('2', {
    id: 2, username: 'stocker', display_name: 'Stocker', role: 'stocker', is_active: true,
  });

  page.context.openUserForm('2');
  assert.equal(page.elements.userDialog.open, true);
  assert.equal(page.elements.userDialogTitle.textContent, 'แก้ไขผู้ใช้');
  assert.equal(page.formElements.password.required, false);

  page.formElements.display_name.value = 'Stock Manager';
  await page.elements.userForm.listeners.submit({
    preventDefault() {},
    currentTarget: page.elements.userForm,
  });

  assert.equal(calls[0].url, '/api/users/2');
  assert.equal(calls[0].options.method, 'PUT');
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    username: 'stocker',
    display_name: 'Stock Manager',
    role: 'stocker',
    is_active: true,
  });
});

test('deactivation is confirmed in a modal and uses the DELETE API', async () => {
  const calls = [];
  const page = createPage(async (url, options = {}) => {
    calls.push({ url, options });
    return response({ message: 'User deactivated' });
  });
  vm.runInContext('userById', page.context).set('2', {
    id: 2, username: 'stocker', display_name: 'Stocker', role: 'stocker', is_active: true,
  });

  page.elements.usersBody.click({
    target: { closest: () => ({ dataset: { action: 'delete', id: '2' } }) },
  });
  assert.equal(page.elements.deleteUserDialog.open, true);
  assert.match(page.elements.deleteUserMessage.textContent, /stocker/);

  await page.elements.confirmDeleteUserButton.click();
  assert.equal(calls[0].url, '/api/users/2');
  assert.equal(calls[0].options.method, 'DELETE');
  assert.equal(page.elements.deleteUserDialog.open, false);
});
