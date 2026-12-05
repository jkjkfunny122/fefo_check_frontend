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
      document: { getElementById: () => navigation },
      window: { location: { pathname } },
      fetch: () => new Promise(() => {}),
      console: { error() {} },
    };
    vm.runInNewContext(`${script}\ninitNavigation();`, context);
    const active = [...navigation.innerHTML.matchAll(/<a class="nav-item active" href="([^"]+)" aria-current="page">/g)];
    assert.deepEqual(active.map((match) => match[1]), expectedHref ? [expectedHref] : [], pathname);
  }
});

test('each page loads and initializes shared navigation', () => {
  for (const name of ['index.html', 'warehouse-overview.html', ...routes.slice(3, 10).map(([route]) => route.slice(1))]) {
    const html = fs.readFileSync(path.join(publicDir, name), 'utf8');
    assert.match(html, /<script src="\/asset\/js\/navigation\.js"><\/script>/, name);
    assert.match(html, /initNavigation\(\);/, name);
    assert.doesNotMatch(html, /function initNavigation\(/, name);
  }
});
