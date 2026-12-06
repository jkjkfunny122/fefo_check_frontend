const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const publicDir = path.join(__dirname, '..', 'public');
const script = fs.readFileSync(path.join(publicDir, 'asset', 'js', 'navigation.js'), 'utf8');
const routes = [
  ['/', '/'],
  ['/index.html', '/'],
  ['/warehouse-overview.html', '/'],
  ['/product-list.html', '/product-list.html'],
  ['/lot-management.html', '/lot-management.html'],
  ['/billing-system.html', '/billing-system.html'],
  ['/sales-invoices.html', '/sales-invoices.html'],
  ['/write-offs.html', '/write-offs.html'],
  ['/stock-movements.html', '/stock-movements.html'],
  ['/user-management.html', '/user-management.html'],
  ['/unknown-product-list.html', null],
];

test('navigation highlights only the matching route', () => {
  for (const [pathname, expectedHref] of routes) {
    const navigation = { innerHTML: '' };
    const context = {
      document: { getElementById: () => navigation, querySelector: () => null },
      window: { location: { pathname } },
      fetch: () => new Promise(() => {}),
      console: { error() {} },
    };
    vm.runInNewContext(`${script}\ninitNavigation();`, context);
    const active = [...navigation.innerHTML.matchAll(/<a class="nav-item active" href="([^"]+)" title="[^"]*" aria-current="page">/g)];
    assert.deepEqual(active.map((match) => match[1]), expectedHref ? [expectedHref] : [], pathname);
  }
});

test('each page loads and initializes shared navigation', () => {
  const tablePages = new Set([
    'warehouse-overview.html',
    'product-list.html',
    'lot-management.html',
    'billing-system.html',
    'sales-invoices.html',
    'write-offs.html',
    'stock-movements.html',
    'user-management.html',
  ]);
  for (const name of ['index.html', 'warehouse-overview.html', ...routes.slice(3, 10).map(([route]) => route.slice(1))]) {
    const html = fs.readFileSync(path.join(publicDir, name), 'utf8');
    assert.match(html, /<script src="\/asset\/js\/navigation\.js"><\/script>/, name);
    assert.match(html, /initNavigation\(\);/, name);
    assert.doesNotMatch(html, /function initNavigation\(/, name);
    if (tablePages.has(name)) assert.match(html, /responsive-tables\.css/, name);
  }
});

test('shared responsive table labels apply to existing and dynamically rendered cells', () => {
  const makeCell = (colSpan = 1) => ({
    colSpan,
    attributes: {},
    hasAttribute(name) { return Object.prototype.hasOwnProperty.call(this.attributes, name); },
    setAttribute(name, value) { this.attributes[name] = value; },
  });
  const firstRow = { cells: [makeCell(), makeCell()] };
  const rows = [firstRow];
  const headers = [{ textContent: 'รหัส' }, { textContent: 'ชื่อสินค้า' }];
  const table = {
    querySelectorAll(selector) {
      if (selector === 'thead tr:last-child th') return headers;
      if (selector === 'tbody tr') return rows;
      return [];
    },
  };
  let updateLabels;
  class TestMutationObserver {
    constructor(callback) { updateLabels = callback; }
    observe(target, options) {
      assert.equal(target, table);
      assert.equal(options.childList, true);
      assert.equal(options.subtree, true);
    }
  }
  const context = {
    document: { querySelectorAll: selector => (selector === '.table-container table' ? [table] : []) },
    MutationObserver: TestMutationObserver,
  };

  vm.runInNewContext(`${script}\ninitializeResponsiveTables();`, context);
  assert.equal(firstRow.cells[0].attributes['data-label'], 'รหัส');
  assert.equal(firstRow.cells[1].attributes['data-label'], 'ชื่อสินค้า');

  const dynamicRow = { cells: [makeCell(), makeCell()] };
  rows.push(dynamicRow);
  updateLabels();
  assert.equal(dynamicRow.cells[0].attributes['data-label'], 'รหัส');
  assert.equal(dynamicRow.cells[1].attributes['data-label'], 'ชื่อสินค้า');

  const summaryRow = { cells: [makeCell(2)] };
  rows.push(summaryRow);
  updateLabels();
  assert.equal(summaryRow.cells[0].hasAttribute('data-label'), false);
});

function createElement() {
  const classes = new Set();
  const listeners = {};
  return {
    attributes: {},
    classList: {
      add: (...names) => names.forEach((name) => classes.add(name)),
      remove: (...names) => names.forEach((name) => classes.delete(name)),
      contains: (name) => classes.has(name),
      toggle: (name, force) => {
        const on = force ?? !classes.has(name);
        if (on) classes.add(name);
        else classes.delete(name);
        return on;
      },
    },
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
    addEventListener(type, listener) {
      listeners[type] = listener;
    },
    click() {
      listeners.click();
    },
    remove() {
      this.removed = true;
    },
  };
}

function setupSidebar({ desktop, stored = {} }) {
  const appShell = createElement();
  const sidebar = createElement();
  const menuToggle = createElement();
  const navigation = createElement();
  const appended = [];
  const mediaQuery = {
    matches: desktop,
    addEventListener(type, listener) {
      this.onChange = listener;
    },
  };
  const context = {
    document: {
      getElementById: (id) => ({ sidebar, menuToggle })[id] ?? navigation,
      querySelector: (selector) => (selector === '.app-shell' ? appShell : null),
      createElement,
      body: { append: (element) => appended.push(element) },
    },
    window: { location: { pathname: '/' }, matchMedia: () => mediaQuery },
    localStorage: {
      getItem: (key) => stored[key] ?? null,
      setItem: (key, value) => {
        stored[key] = value;
      },
    },
    fetch: () => new Promise(() => {}),
    console: { error() {} },
  };
  vm.runInNewContext(`${script}\ninitNavigation();`, context);
  return { appShell, sidebar, menuToggle, mediaQuery, appended, stored };
}

test('desktop menu button collapses the sidebar and remembers the choice', () => {
  const { appShell, menuToggle, stored } = setupSidebar({ desktop: true, stored: { 'fefo-sidebar-collapsed': '1' } });
  assert.equal(appShell.classList.contains('sidebar-collapsed'), true);

  menuToggle.click();
  assert.equal(appShell.classList.contains('sidebar-collapsed'), false);
  assert.equal(menuToggle.attributes['aria-label'], 'พับเมนู');
  assert.equal(stored['fefo-sidebar-collapsed'], '0');
});

test('mobile menu button opens a drawer that closes from the overlay or when resized to desktop', () => {
  const { sidebar, menuToggle, mediaQuery, appended } = setupSidebar({ desktop: false });
  menuToggle.click();
  assert.equal(sidebar.classList.contains('open'), true);
  assert.equal(appended.length, 1);

  appended[0].click();
  assert.equal(sidebar.classList.contains('open'), false);
  assert.equal(appended[0].removed, true);

  menuToggle.click();
  mediaQuery.matches = true;
  mediaQuery.onChange();
  assert.equal(sidebar.classList.contains('open'), false);
  assert.equal(appended[1].removed, true);
});

