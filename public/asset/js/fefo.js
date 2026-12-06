(() => {
  const STORE_KEY = 'fefo-demo-v1';
  const roles = { admin: 'ผู้ดูแลระบบ', stocker: 'เจ้าหน้าที่คลัง', cashier: 'แคชเชียร์' };
  const pages = [
    { id: 'dashboard', label: 'ภาพรวม', icon: '▦', roles: ['admin', 'stocker', 'cashier'] },
    { id: 'pos', label: 'คิดเงิน', icon: '▣', roles: ['admin', 'cashier'] },
    { id: 'lots', label: 'จัดการ Lot', icon: '▤', roles: ['admin', 'stocker'] },
    { id: 'products', label: 'รายการสินค้า', icon: '◈', roles: ['admin', 'stocker'] },
    { id: 'disposals', label: 'รายการตัดจ่าย', icon: '⇣', roles: ['admin', 'stocker'] },
    { id: 'bills', label: 'บิลขาย', icon: '▧', roles: ['admin', 'cashier'] },
    { id: 'movements', label: 'ความเคลื่อนไหว', icon: '↔', roles: ['admin', 'stocker'] },
    { id: 'users', label: 'จัดการผู้ใช้', icon: '♙', roles: ['admin'] },
  ];

  const day = (offset = 0) => {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };
  const dateAgo = (offset) => {
    const date = new Date();
    date.setDate(date.getDate() - offset);
    return date.toISOString();
  };
  const defaultState = () => ({
    user: { id: 'u1', name: 'System Admin', role: 'admin' },
    products: [
      { id: 'p1', code: 'FD-001', name: 'นมสดพาสเจอร์ไรส์', category: 'นมและเครื่องดื่ม', price: 45, unit: 'ขวด', icon: '🥛' },
      { id: 'p2', code: 'FD-002', name: 'โยเกิร์ตรสธรรมชาติ', category: 'อาหารแช่เย็น', price: 32, unit: 'ถ้วย', icon: '🥣' },
      { id: 'p3', code: 'FD-003', name: 'ขนมปังโฮลวีต', category: 'เบเกอรี่', price: 58, unit: 'แพ็ก', icon: '🍞' },
      { id: 'p4', code: 'FD-004', name: 'น้ำส้มคั้นสด', category: 'นมและเครื่องดื่ม', price: 49, unit: 'ขวด', icon: '🍊' },
      { id: 'p5', code: 'FD-005', name: 'สลัดผักรวม', category: 'อาหารแช่เย็น', price: 69, unit: 'กล่อง', icon: '🥗' },
    ],
    lots: [
      { id: 'l1', code: 'LOT-26001', productId: 'p1', expiry: day(2), qty: 18, receivedAt: day(-5), supplier: 'ฟาร์มสุขใจ' },
      { id: 'l2', code: 'LOT-26002', productId: 'p1', expiry: day(12), qty: 34, receivedAt: day(-2), supplier: 'ฟาร์มสุขใจ' },
      { id: 'l3', code: 'LOT-26003', productId: 'p2', expiry: day(1), qty: 12, receivedAt: day(-6), supplier: 'แดรี่โฮม' },
      { id: 'l4', code: 'LOT-26004', productId: 'p3', expiry: day(5), qty: 21, receivedAt: day(-1), supplier: 'อบอุ่นเบเกอรี่' },
      { id: 'l5', code: 'LOT-26005', productId: 'p4', expiry: day(-1), qty: 4, receivedAt: day(-8), supplier: 'สวนส้มดี' },
      { id: 'l6', code: 'LOT-26006', productId: 'p5', expiry: day(3), qty: 9, receivedAt: day(-2), supplier: 'ผักสดฟาร์ม' },
    ],
    bills: [
      { id: 'B-1006', createdAt: dateAgo(0), cashier: 'System Admin', items: [{ productId: 'p1', lotCode: 'LOT-26001', qty: 2, price: 45 }], total: 90, status: 'paid' },
      { id: 'B-1005', createdAt: dateAgo(1), cashier: 'System Admin', items: [{ productId: 'p2', lotCode: 'LOT-26003', qty: 3, price: 32 }, { productId: 'p4', lotCode: 'LOT-26005', qty: 1, price: 49 }], total: 145, status: 'paid' },
      { id: 'B-1004', createdAt: dateAgo(2), cashier: 'System Admin', items: [{ productId: 'p3', lotCode: 'LOT-26004', qty: 1, price: 58 }], total: 58, status: 'paid' },
    ],
    movements: [
      { id: 'M-901', createdAt: dateAgo(0), type: 'ขายสินค้า', productId: 'p1', lotCode: 'LOT-26001', qty: -2, user: 'System Admin', detail: 'บิล B-1006' },
      { id: 'M-900', createdAt: dateAgo(1), type: 'รับเข้า', productId: 'p2', lotCode: 'LOT-26003', qty: 24, user: 'System Admin', detail: 'รับสินค้าเข้าคลัง' },
      { id: 'M-899', createdAt: dateAgo(2), type: 'ตัดจ่าย', productId: 'p4', lotCode: 'LOT-26005', qty: -2, user: 'System Admin', detail: 'สินค้าหมดอายุ' },
    ],
    disposals: [
      { id: 'D-014', createdAt: dateAgo(2), productId: 'p4', lotCode: 'LOT-26005', qty: 2, reason: 'สินค้าหมดอายุ', status: 'done', user: 'System Admin' },
    ],
    users: [
      { id: 'u1', name: 'System Admin', username: 'admin', role: 'admin', status: 'active' },
      { id: 'u2', name: 'สมชาย ใจดี', username: 'somchai', role: 'stocker', status: 'active' },
      { id: 'u3', name: 'สุดา รักงาน', username: 'suda', role: 'cashier', status: 'active' },
    ],
    billsCounter: 1007,
    movementsCounter: 902,
    disposalsCounter: 15,
    cart: [],
  });

  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[char]));
  const money = (value) => new Intl.NumberFormat('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value) || 0);
  const dateText = (value, includeTime = false) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '-';
    return new Intl.DateTimeFormat('th-TH', includeTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }).format(date);
  };
  const id = (prefix) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`.toUpperCase();
  const loadState = () => {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    const defaults = defaultState();
    return { ...defaults, ...parsed, user: { ...defaults.user, ...parsed.user }, cart: Array.isArray(parsed.cart) ? parsed.cart : [] };
  };

  let state;
  try {
    state = loadState();
  } catch (error) {
    console.error('Unable to load the saved FEFO demo data.', error);
    state = defaultState();
  }
  let activePage = 'dashboard';
  let currentSearch = '';
  let lotStatusFilter = 'all';

  const save = () => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (error) {
      console.error('Unable to save the FEFO demo data.', error);
      toast('บันทึกข้อมูลไม่สำเร็จ พื้นที่จัดเก็บในเบราว์เซอร์อาจเต็ม', true);
    }
  };
  const toast = (message, error = false) => {
    const item = document.createElement('div');
    item.className = `toast${error ? ' error' : ''}`;
    item.textContent = message;
    document.getElementById('toastRoot').append(item);
    window.setTimeout(() => item.remove(), 3000);
  };
  const productById = (productId) => state.products.find((product) => product.id === productId);
  const productForLot = (lot) => productById(lot.productId);
  const eligibleLots = (productId) => state.lots
    .filter((lot) => lot.productId === productId && lot.qty > 0 && lot.expiry >= day())
    .sort((a, b) => a.expiry.localeCompare(b.expiry));
  const expiryDays = (expiry) => Math.ceil((new Date(`${expiry}T00:00:00`) - new Date(`${day()}T00:00:00`)) / 86400000);
  const expiryStatus = (lot) => {
    const days = expiryDays(lot.expiry);
    if (lot.qty <= 0) return ['หมดสต็อก', 'gray'];
    if (days < 0) return ['หมดอายุ', 'red'];
    if (days <= 3) return ['ใกล้หมดอายุ', 'orange'];
    return ['ปกติ', 'green'];
  };
  const addMovement = (type, lot, quantity, detail) => {
    state.movements.unshift({
      id: `M-${state.movementsCounter++}`,
      createdAt: new Date().toISOString(),
      type,
      productId: lot.productId,
      lotCode: lot.code,
      qty: quantity,
      user: state.user.name,
      detail,
    });
  };
  const nav = () => {
    const allowed = pages.filter((page) => page.roles.includes(state.user.role));
    if (!allowed.some((page) => page.id === activePage)) activePage = 'dashboard';
    document.getElementById('navigation').innerHTML = allowed.map((page) => `
      <button class="nav-item${activePage === page.id ? ' active' : ''}" data-page="${page.id}">
        <span class="nav-icon">${page.icon}</span><span>${page.label}</span>
        ${page.id === 'lots' && state.lots.filter((lot) => lot.qty > 0 && expiryDays(lot.expiry) >= 0 && expiryDays(lot.expiry) <= 3).length ? `<span class="nav-count">${state.lots.filter((lot) => lot.qty > 0 && expiryDays(lot.expiry) >= 0 && expiryDays(lot.expiry) <= 3).length}</span>` : ''}
      </button>`).join('');
    document.getElementById('userName').textContent = state.user.name;
    document.getElementById('userRole').textContent = roles[state.user.role];
    document.getElementById('userAvatar').textContent = state.user.name.charAt(0).toUpperCase();
    document.getElementById('topAvatar').textContent = state.user.name.charAt(0).toUpperCase();
    document.getElementById('todayLabel').textContent = new Intl.DateTimeFormat('th-TH', { dateStyle: 'full' }).format(new Date());
    document.getElementById('pageCrumb').textContent = pages.find((page) => page.id === activePage)?.label || 'ภาพรวม';
    document.querySelectorAll('.nav-item').forEach((button) => button.classList.toggle('active', button.dataset.page === activePage));
  };
  const heading = (eyebrow, title, description, actions = '') => `
    <div class="page-heading"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${description}</p></div><div class="heading-actions">${actions}</div></div>`;
  const table = (headers, rows, empty = 'ยังไม่มีข้อมูล') => `
    <div class="table-scroll"><table class="data-table"><thead><tr>${headers.map((header) => `<th>${header}</th>`).join('')}</tr></thead>
    <tbody>${rows || `<tr><td class="empty-cell" colspan="${headers.length}">${empty}</td></tr>`}</tbody></table></div>`;
  const productCell = (product) => `<div class="product-cell"><span class="product-image">${escapeHtml(product?.icon || '◈')}</span><span class="product-name"><b>${escapeHtml(product?.name || 'ไม่พบสินค้า')}</b><small>${escapeHtml(product?.code || '-')}</small></span></div>`;
  const pill = (text, color) => `<span class="pill ${color}">${escapeHtml(text)}</span>`;
  const metric = (label, value, note, icon, color) => `
    <div class="metric-card"><div class="metric-top"><span>${label}</span><span class="metric-symbol ${color}">${icon}</span></div><div class="metric-value">${value}</div><div class="metric-foot">${note}</div></div>`;

  function dashboard() {
    const qty = state.lots.reduce((sum, lot) => sum + Math.max(0, lot.qty), 0);
    const expiry = state.lots.filter((lot) => lot.qty > 0 && expiryDays(lot.expiry) >= 0 && expiryDays(lot.expiry) <= 3);
    const revenue = state.bills.filter((bill) => bill.status === 'paid' && new Date(bill.createdAt).toDateString() === new Date().toDateString()).reduce((sum, bill) => sum + bill.total, 0);
    const last7 = Array.from({ length: 7 }, (_, index) => {
      const target = new Date();
      target.setDate(target.getDate() - (6 - index));
      const sales = state.bills.filter((bill) => bill.status === 'paid' && new Date(bill.createdAt).toDateString() === target.toDateString()).reduce((sum, bill) => sum + bill.total, 0);
      return { label: new Intl.DateTimeFormat('th-TH', { weekday: 'short' }).format(target), sales };
    });
    const maxSales = Math.max(...last7.map((entry) => entry.sales), 100);
    const bars = last7.map((entry) => `<div class="chart-column"><span class="chart-bar" style="height:${Math.max(4, entry.sales / maxSales * 90)}%"></span><span class="chart-bar secondary" style="height:${Math.max(4, (entry.sales * .58) / maxSales * 90)}%"></span><span class="chart-label">${entry.label}</span></div>`).join('');
    const expiring = state.lots.filter((lot) => lot.qty > 0 && expiryDays(lot.expiry) >= 0).sort((a, b) => a.expiry.localeCompare(b.expiry)).slice(0, 5);
    const movements = state.movements.slice(0, 5).map((move) => {
      const product = productById(move.productId);
      const color = move.qty > 0 ? 'green' : move.type === 'ตัดจ่าย' ? 'red' : 'orange';
      return `<tr><td><span class="product-name"><b>${escapeHtml(move.type)}</b><small>${escapeHtml(move.detail)}</small></span></td><td>${escapeHtml(product?.name || '-')}</td><td>${escapeHtml(move.lotCode)}</td><td>${pill(`${move.qty > 0 ? '+' : ''}${move.qty}`, color)}</td><td>${escapeHtml(move.user)}</td><td>${dateText(move.createdAt, true)}</td></tr>`;
    }).join('');
    return `${heading('ภาพรวมคลังสินค้า', `สวัสดี ${escapeHtml(state.user.name)} 👋`, 'นี่คือภาพรวมสถานะคลังสินค้าของคุณในวันนี้', '<button class="button" data-action="export">⇩ <span>ส่งออกรายงาน</span></button><button class="button primary" data-page="lots">＋ รับสินค้าเข้า</button>')}
      <div class="metric-grid">
        ${metric('สินค้าทั้งหมด', state.products.length, '<b>รายการสินค้า</b> ในระบบ', '◈', 'blue')}
        ${metric('จำนวนคงเหลือ', qty.toLocaleString('th-TH'), 'ชิ้นในคลังสินค้าทั้งหมด', '▤', 'green')}
        ${metric('ใกล้หมดอายุ', expiry.length, `<span style="color:var(--orange)">ล็อตภายใน 3 วัน</span>`, '◷', 'orange')}
        ${metric('ยอดขายวันนี้', `฿${money(revenue)}`, `${state.bills.filter((bill) => bill.status === 'paid' && new Date(bill.createdAt).toDateString() === new Date().toDateString()).length} บิลที่ชำระแล้ว`, '↗', 'blue')}
      </div>
      <div class="dashboard-grid">
        <div class="panel"><div class="panel-heading"><div><h2>ภาพรวมยอดขาย</h2><p>ยอดขาย 7 วันล่าสุด</p></div><div class="chart-legend"><span><i class="legend-dot"></i>ยอดขาย</span><span><i class="legend-dot orange"></i>เป้าหมาย</span></div></div><div class="chart-area"><div class="chart-grid"><span></span><span></span><span></span><span></span></div>${bars}</div></div>
        <div class="panel"><div class="panel-heading"><div><h2>ใกล้หมดอายุ</h2><p>สินค้าเรียงตามวันหมดอายุ</p></div><button class="text-link" data-page="lots">ดูทั้งหมด →</button></div><div class="expiry-list">${expiring.length ? expiring.map((lot) => {
          const product = productForLot(lot);
          const days = expiryDays(lot.expiry);
          return `<div class="expiry-row"><span class="expiry-mark">◷</span><span class="expiry-product"><b>${escapeHtml(product?.name || '-')}</b><small>${escapeHtml(lot.code)} · ${lot.qty} ${escapeHtml(product?.unit || 'ชิ้น')}</small></span><span class="expiry-date"><b>${days === 0 ? 'วันนี้' : `${days} วัน`}</b>${dateText(lot.expiry)}</span></div>`;
        }).join('') : '<div class="empty-cell">ไม่มีล็อตใกล้หมดอายุ</div>'}</div></div>
      </div>
      <div class="panel" style="margin-bottom:16px"><div class="panel-heading" style="margin-bottom:13px"><div><h2>ทำรายการด่วน</h2><p>ทางลัดไปยังระบบที่ใช้บ่อย</p></div></div><div class="quick-actions">
        <button class="quick-action" data-page="pos"><i>▣</i><span><b>คิดเงินหน้าร้าน</b><small>สแกนบาร์โค้ด LOT เพื่อขาย</small></span></button>
        <button class="quick-action" data-action="add-lot"><i>＋</i><span><b>รับสินค้าเข้าคลัง</b><small>เพิ่มล็อตสินค้าและวันหมดอายุ</small></span></button>
        <button class="quick-action" data-page="disposals"><i>⇣</i><span><b>ทำรายการตัดจ่าย</b><small>จัดการสินค้าหมดอายุหรือเสียหาย</small></span></button>
      </div></div>
      <div class="table-panel"><div class="table-toolbar"><div class="table-toolbar-left"><h2 class="table-title">ความเคลื่อนไหวล่าสุด</h2></div><div class="table-toolbar-right"><button class="text-link" data-page="movements">ดูทั้งหมด →</button></div></div>
      ${table(['ประเภท', 'สินค้า', 'Lot', 'จำนวน', 'ผู้ทำรายการ', 'วันที่'], movements, 'ยังไม่มีความเคลื่อนไหว')}</div>`;
  }

  function productsPage() {
    const term = currentSearch.toLocaleLowerCase();
    const rows = state.products.filter((product) => `${product.name} ${product.code} ${product.category}`.toLocaleLowerCase().includes(term)).map((product) => {
      const lots = state.lots.filter((lot) => lot.productId === product.id);
      const stock = lots.reduce((sum, lot) => sum + Math.max(0, lot.qty), 0);
      return `<tr><td>${productCell(product)}</td><td>${escapeHtml(product.category)}</td><td>฿${money(product.price)}</td><td>${stock} ${escapeHtml(product.unit)}</td><td>${lots.length} ล็อต</td><td>${stock ? pill('พร้อมขาย', 'green') : pill('หมดสต็อก', 'gray')}</td><td><div class="row-actions"><button class="row-action" title="แก้ไข" data-action="edit-product" data-id="${escapeHtml(product.id)}">✎</button><button class="row-action" title="ลบ" data-action="delete-product" data-id="${escapeHtml(product.id)}">×</button></div></td></tr>`;
    }).join('');
    return `${heading('คลังสินค้า', 'รายการสินค้า', 'จัดการข้อมูลสินค้า ราคา และหมวดหมู่', '<button class="button primary" data-action="add-product">＋ เพิ่มสินค้า</button>')}
      <div class="table-panel"><div class="table-toolbar"><div class="table-toolbar-left"><h2 class="table-title">สินค้าทั้งหมด <span style="color:var(--muted);font-weight:400">(${state.products.length})</span></h2></div><div class="table-toolbar-right"><label class="search-box">⌕ <input data-search placeholder="ค้นหาสินค้า..." value="${escapeHtml(currentSearch)}"></label></div></div>
      ${table(['สินค้า', 'หมวดหมู่', 'ราคาขาย', 'คงเหลือ', 'จำนวนล็อต', 'สถานะ', ''], rows, 'ไม่พบสินค้า')}<div class="table-footer"><span>แสดง ${state.products.length} รายการ</span><span>ปรับปรุงข้อมูลล่าสุดวันนี้</span></div></div>`;
  }

  function lotsPage() {
    const term = currentSearch.toLocaleLowerCase();
    const rows = state.lots.filter((lot) => {
      const product = productForLot(lot);
      const days = expiryDays(lot.expiry);
      const statusMatches = lotStatusFilter === 'all'
        || (lotStatusFilter === 'expiring' && days >= 0 && days <= 3 && lot.qty > 0)
        || (lotStatusFilter === 'expired' && days < 0 && lot.qty > 0);
      return statusMatches && `${lot.code} ${product?.name || ''} ${lot.supplier || ''}`.toLocaleLowerCase().includes(term);
    }).sort((a, b) => a.expiry.localeCompare(b.expiry)).map((lot) => {
      const product = productForLot(lot);
      const [status, color] = expiryStatus(lot);
      const left = expiryDays(lot.expiry);
      const expiry = left < 0 ? `${Math.abs(left)} วันที่แล้ว` : left === 0 ? 'วันนี้' : `${left} วัน`;
      return `<tr><td><span class="product-name"><b>${escapeHtml(lot.code)}</b><small>${escapeHtml(lot.supplier || 'ไม่ระบุผู้จำหน่าย')}</small></span></td><td>${productCell(product || {})}</td><td>${dateText(lot.receivedAt)}</td><td>${dateText(lot.expiry)}<small style="display:block;color:${left <= 3 ? 'var(--orange)' : 'var(--muted)'};margin-top:3px">${expiry}</small></td><td><b>${lot.qty}</b> ${escapeHtml(product?.unit || 'ชิ้น')}</td><td>${pill(status, color)}</td><td><div class="row-actions"><button class="row-action" title="พิมพ์ฉลากบาร์โค้ด" data-action="print-lot" data-id="${escapeHtml(lot.id)}">▤</button><button class="row-action" title="แก้ไข" data-action="edit-lot" data-id="${escapeHtml(lot.id)}">✎</button><button class="row-action" title="ลบ" data-action="delete-lot" data-id="${escapeHtml(lot.id)}">×</button></div></td></tr>`;
    }).join('');
    return `${heading('คลังสินค้า', 'จัดการ Lot', 'รับเข้า ติดตามวันหมดอายุ และควบคุมสต็อกตามหลัก FEFO', '<button class="button" data-action="print-settings">▤ ขนาดฉลาก</button><button class="button primary" data-action="add-lot">＋ รับสินค้าเข้า</button>')}
      <div class="metric-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">
        ${metric('ล็อตที่มีสินค้า', state.lots.filter((lot) => lot.qty > 0).length, 'ล็อตในคลังทั้งหมด', '▤', 'blue')}
        ${metric('ใกล้หมดอายุ', state.lots.filter((lot) => lot.qty > 0 && expiryDays(lot.expiry) >= 0 && expiryDays(lot.expiry) <= 3).length, 'ภายใน 3 วัน', '◷', 'orange')}
        ${metric('หมดอายุแล้ว', state.lots.filter((lot) => lot.qty > 0 && expiryDays(lot.expiry) < 0).length, 'รอตัดจ่ายออกจากคลัง', '!', 'red')}
      </div>
      <div class="table-panel"><div class="table-toolbar"><div class="table-toolbar-left"><h2 class="table-title">ล็อตสินค้าทั้งหมด (${state.lots.length})</h2><select class="filter-select" id="lotFilter"><option value="all">ทุกสถานะ</option><option value="expiring">ใกล้หมดอายุ</option><option value="expired">หมดอายุ</option></select></div><div class="table-toolbar-right"><label class="search-box">⌕ <input data-search placeholder="ค้นหา Lot หรือสินค้า..." value="${escapeHtml(currentSearch)}"></label></div></div>
      ${table(['Lot / ผู้จำหน่าย', 'สินค้า', 'วันที่รับเข้า', 'วันหมดอายุ', 'จำนวนคงเหลือ', 'สถานะ', ''], rows, 'ไม่พบ Lot')}<div class="table-footer"><span>เรียงตามวันหมดอายุ (FEFO)</span><span>${state.lots.length} ล็อต</span></div></div>`;
  }

  function posPage() {
    const cart = state.cart.map((item, index) => {
      const lot = state.lots.find((entry) => entry.id === item.lotId);
      const product = productForLot(lot || {});
      return `<div class="cart-row"><span class="product-image">${escapeHtml(product?.icon || '◈')}</span><span class="cart-row-info"><b>${escapeHtml(product?.name || 'ไม่พบสินค้า')}</b><small>${escapeHtml(lot?.code || 'Lot ถูกลบ')} · ฿${money(product?.price)}</small></span><span class="quantity-control"><button data-action="cart-qty" data-index="${index}" data-delta="-1">−</button><span>${item.qty}</span><button data-action="cart-qty" data-index="${index}" data-delta="1">＋</button></span><button class="cart-remove" data-action="cart-remove" data-index="${index}">×</button></div>`;
    }).join('');
    const suggestions = currentSearch ? state.products.filter((product) => `${product.name} ${product.code}`.toLocaleLowerCase().includes(currentSearch.toLocaleLowerCase())).map((product) => {
      const available = eligibleLots(product.id).reduce((sum, lot) => sum + lot.qty, 0);
      return `<tr><td>${productCell(product)}</td><td>฿${money(product.price)}</td><td>${available} ${escapeHtml(product.unit)}</td><td><button class="button small" data-action="pos-add-product" data-id="${escapeHtml(product.id)}" ${available ? '' : 'disabled'}>＋ เลือกสินค้า</button></td></tr>`;
    }).join('') : '';
    const total = state.cart.reduce((sum, item) => {
      const lot = state.lots.find((entry) => entry.id === item.lotId);
      return sum + (productForLot(lot || {})?.price || 0) * item.qty;
    }, 0);
    return `${heading('ขายหน้าร้าน', 'ระบบคิดเงิน', 'สแกนบาร์โค้ด LOT เพื่อเลือกล็อตที่ถูกต้องและตัดสต็อกตาม FEFO', `<span class="date-chip">${dateText(new Date())}</span>`)}
      <div class="pos-layout"><div class="pos-main">
        <label class="search-box pos-search">▤ <input id="posBarcode" autocomplete="off" placeholder="สแกนบาร์โค้ด LOT เช่น LOT-26001 แล้วกด Enter"></label>
        <label class="search-box pos-search" style="margin-bottom:13px">⌕ <input data-pos-search autocomplete="off" placeholder="ค้นหาสินค้าจากชื่อหรือรหัส..." value="${escapeHtml(currentSearch)}"></label>
        <div class="pos-hint">ⓘ รับเฉพาะ Barcode LOT เท่านั้น · ค้นหาชื่อสินค้าเพื่อเลือกขายได้เช่นกัน</div>
        ${currentSearch ? `<div class="table-panel" style="margin-bottom:13px">${table(['สินค้า', 'ราคา', 'พร้อมขาย', ''], suggestions, 'ไม่พบสินค้า')}</div>` : ''}
        <div class="pos-cart"><div class="panel-heading"><div><h2>รายการในบิล</h2><p>${state.cart.length} รายการ</p></div><button class="text-link" data-action="cart-clear">ล้างรายการ</button></div>${cart || '<div class="empty-cell">สแกนบาร์โค้ด LOT หรือค้นหาสินค้าเพื่อเริ่มขาย</div>'}</div>
      </div><aside class="pos-cart"><div class="panel-heading"><div><h2>สรุปการชำระเงิน</h2><p>ตรวจสอบรายการก่อนรับชำระ</p></div></div>
        <div class="summary-line"><span>จำนวนสินค้า</span><span>${state.cart.reduce((sum, item) => sum + item.qty, 0)} ชิ้น</span></div>
        <div class="summary-line"><span>ส่วนลด</span><span>฿0.00</span></div><div class="summary-line total"><span>ยอดสุทธิ</span><span>฿${money(total)}</span></div>
        <button class="button primary checkout-button" data-action="checkout" ${state.cart.length ? '' : 'disabled'}>รับชำระเงิน →</button>
        <p style="font-size:9px;color:var(--muted);text-align:center;line-height:1.6;margin:11px 0 0">ระบบจะตัดสินค้าจากล็อตที่วันหมดอายุก่อนโดยอัตโนมัติ</p>
      </aside></div>`;
  }

  function billsPage() {
    const rows = state.bills.filter((bill) => bill.id.toLocaleLowerCase().includes(currentSearch.toLocaleLowerCase()) || bill.cashier.toLocaleLowerCase().includes(currentSearch.toLocaleLowerCase())).map((bill) => {
      const itemCount = bill.items.reduce((sum, item) => sum + item.qty, 0);
      return `<tr><td><b>${escapeHtml(bill.id)}</b></td><td>${dateText(bill.createdAt, true)}</td><td>${escapeHtml(bill.cashier)}</td><td>${itemCount} ชิ้น</td><td><b>฿${money(bill.total)}</b></td><td>${pill(bill.status === 'paid' ? 'ชำระแล้ว' : 'ยกเลิกแล้ว', bill.status === 'paid' ? 'green' : 'gray')}</td><td>${bill.status === 'paid' ? `<button class="button small" data-action="cancel-bill" data-id="${escapeHtml(bill.id)}">ยกเลิกบิล</button>` : `<span style="color:var(--muted)">${escapeHtml(bill.cancelNote || '')}</span>`}</td></tr>`;
    }).join('');
    return `${heading('ขายหน้าร้าน', 'บิลขาย', 'ตรวจสอบประวัติการขายและจัดการยกเลิกบิล', '<button class="button primary" data-page="pos">＋ สร้างบิลใหม่</button>')}
      <div class="table-panel"><div class="table-toolbar"><div class="table-toolbar-left"><h2 class="table-title">รายการบิล (${state.bills.length})</h2></div><div class="table-toolbar-right"><label class="search-box">⌕ <input data-search placeholder="ค้นหาเลขที่บิล..." value="${escapeHtml(currentSearch)}"></label></div></div>
      ${table(['เลขที่บิล', 'วันที่ / เวลา', 'แคชเชียร์', 'สินค้า', 'ยอดรวม', 'สถานะ', 'จัดการ'], rows, 'ยังไม่มีบิลขาย')}</div>`;
  }

  function movementsPage() {
    const rows = state.movements.filter((move) => {
      const product = productById(move.productId);
      return `${move.type} ${move.lotCode} ${move.user} ${product?.name || ''}`.toLocaleLowerCase().includes(currentSearch.toLocaleLowerCase());
    }).map((move) => {
      const product = productById(move.productId);
      const color = move.qty > 0 ? 'green' : move.type === 'ตัดจ่าย' ? 'red' : 'orange';
      return `<tr><td><b>${escapeHtml(move.id)}</b></td><td>${dateText(move.createdAt, true)}</td><td>${pill(move.type, color)}</td><td>${productCell(product || {})}</td><td>${escapeHtml(move.lotCode)}</td><td><b style="color:${move.qty > 0 ? 'var(--green)' : 'var(--red)'}">${move.qty > 0 ? '+' : ''}${move.qty}</b></td><td>${escapeHtml(move.user)}</td><td>${escapeHtml(move.detail)}</td></tr>`;
    }).join('');
    return `${heading('คลังสินค้า', 'ความเคลื่อนไหวสต็อก', 'ติดตามประวัติรับเข้า ขายสินค้า และตัดจ่าย พร้อมผู้ทำรายการ', '<button class="button" data-action="export">⇩ ส่งออกรายงาน</button>')}
      <div class="table-panel"><div class="table-toolbar"><div class="table-toolbar-left"><h2 class="table-title">รายการเคลื่อนไหว (${state.movements.length})</h2></div><div class="table-toolbar-right"><label class="search-box">⌕ <input data-search placeholder="ค้นหารายการ..." value="${escapeHtml(currentSearch)}"></label></div></div>
      ${table(['รหัส', 'วันที่ / เวลา', 'ประเภท', 'สินค้า', 'Lot', 'จำนวน', 'ผู้ทำรายการ', 'หมายเหตุ'], rows, 'ยังไม่มีความเคลื่อนไหว')}</div>`;
  }

  function disposalsPage() {
    const rows = state.disposals.filter((item) => `${item.id} ${item.reason} ${item.lotCode}`.toLocaleLowerCase().includes(currentSearch.toLocaleLowerCase())).map((item) => {
      const product = productById(item.productId);
      const active = item.status === 'pending';
      return `<tr><td><b>${escapeHtml(item.id)}</b></td><td>${dateText(item.createdAt, true)}</td><td>${productCell(product || {})}</td><td>${escapeHtml(item.lotCode)}</td><td>${item.qty}</td><td>${escapeHtml(item.reason)}</td><td>${pill(active ? 'รอดำเนินการ' : item.status === 'cancelled' ? 'ยกเลิก' : 'ตัดจ่ายแล้ว', active ? 'orange' : item.status === 'cancelled' ? 'gray' : 'green')}</td><td><div class="row-actions">${active ? `<button class="row-action" title="แก้ไข" data-action="edit-disposal" data-id="${escapeHtml(item.id)}">✎</button><button class="row-action" title="ยกเลิก" data-action="cancel-disposal" data-id="${escapeHtml(item.id)}">×</button><button class="button small" data-action="complete-disposal" data-id="${escapeHtml(item.id)}">ยืนยันตัดจ่าย</button>` : ''}</div></td></tr>`;
    }).join('');
    return `${heading('คลังสินค้า', 'รายการตัดจ่าย', 'สร้าง แก้ไข หรือยกเลิกรายการตัดสินค้าออกจากสต็อก', '<button class="button primary" data-action="add-disposal">＋ สร้างรายการตัดจ่าย</button>')}
      <div class="table-panel"><div class="table-toolbar"><div class="table-toolbar-left"><h2 class="table-title">รายการตัดจ่าย (${state.disposals.length})</h2></div><div class="table-toolbar-right"><label class="search-box">⌕ <input data-search placeholder="ค้นหารายการ..." value="${escapeHtml(currentSearch)}"></label></div></div>
      ${table(['เลขที่', 'วันที่', 'สินค้า', 'Lot', 'จำนวน', 'เหตุผล', 'สถานะ', 'จัดการ'], rows, 'ยังไม่มีรายการตัดจ่าย')}</div>`;
  }

  function usersPage() {
    const rows = state.users.map((user) => `<tr><td><div class="product-cell"><span class="avatar">${escapeHtml(user.name.charAt(0))}</span><span class="product-name"><b>${escapeHtml(user.name)}</b><small>@${escapeHtml(user.username)}</small></span></div></td><td>${pill(roles[user.role], user.role === 'admin' ? 'orange' : user.role === 'stocker' ? 'green' : 'gray')}</td><td>${pill(user.status === 'active' ? 'ใช้งาน' : 'ปิดใช้งาน', user.status === 'active' ? 'green' : 'gray')}</td><td>${user.lastLogin ? dateText(user.lastLogin, true) : '—'}</td><td><div class="row-actions"><button class="row-action" title="แก้ไข" data-action="edit-user" data-id="${escapeHtml(user.id)}">✎</button><button class="row-action" title="ลบ" data-action="delete-user" data-id="${escapeHtml(user.id)}">×</button></div></td></tr>`).join('');
    return `${heading('ตั้งค่าระบบ', 'จัดการผู้ใช้', 'กำหนดบทบาทและสิทธิ์การใช้งานในโหมดทดลอง', '<button class="button primary" data-action="add-user">＋ เพิ่มผู้ใช้</button>')}
      <div class="pos-hint" style="margin-bottom:15px">โหมดต้นแบบ: บทบาทผู้ใช้จำลองเพื่อแสดงหน้าจอสิทธิ์เท่านั้น ไม่มีระบบล็อกอินจริง</div>
      <div class="table-panel"><div class="table-toolbar"><div class="table-toolbar-left"><h2 class="table-title">ผู้ใช้ทั้งหมด (${state.users.length})</h2></div><button class="text-link" data-action="switch-user">เปลี่ยนผู้ใช้ทดลอง →</button></div>
      ${table(['ผู้ใช้', 'บทบาท', 'สถานะ', 'เข้าสู่ระบบล่าสุด', ''], rows, 'ยังไม่มีผู้ใช้')}</div>`;
  }

  function render() {
    nav();
    const content = {
      dashboard,
      products: productsPage,
      lots: lotsPage,
      pos: posPage,
      bills: billsPage,
      movements: movementsPage,
      disposals: disposalsPage,
      users: usersPage,
    }[activePage]();
    document.getElementById('pageContent').innerHTML = content;
  }

  function openModal(title, subtitle, body, onSubmit, options = {}) {
    const root = document.getElementById('modalRoot');
    root.innerHTML = `<div class="modal-backdrop" data-action="close-modal"><section class="modal${options.wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
      <div class="modal-header"><div><h2 id="modalTitle">${title}</h2><p>${subtitle}</p></div><button class="modal-close" data-action="close-modal" aria-label="ปิด">×</button></div>
      <form id="modalForm"><div class="modal-body">${body}</div><div class="modal-footer"><button type="button" class="button" data-action="close-modal">ยกเลิก</button><button type="submit" class="button primary">${options.submit || 'บันทึกข้อมูล'}</button></div></form></section></div>`;
    root.dataset.onSubmit = onSubmit;
    const first = root.querySelector('input,select');
    if (first) first.focus();
  }
  const closeModal = () => { document.getElementById('modalRoot').innerHTML = ''; };
  const field = (label, name, value = '', type = 'text', options = {}) => `<div class="field"><label for="${name}">${label}</label><input id="${name}" name="${name}" type="${type}" value="${escapeHtml(value)}" ${options.required ? 'required' : ''} ${options.min !== undefined ? `min="${options.min}"` : ''} ${options.max !== undefined ? `max="${options.max}"` : ''} ${options.step ? `step="${options.step}"` : ''} ${options.maxLength ? `maxlength="${options.maxLength}"` : ''} ${options.placeholder ? `placeholder="${escapeHtml(options.placeholder)}"` : ''}>${options.hint ? `<span class="field-hint">${options.hint}</span>` : ''}</div>`;
  const selectField = (label, name, options, value) => `<div class="field"><label for="${name}">${label}</label><select id="${name}" name="${name}" required>${options.map(([key, text]) => `<option value="${escapeHtml(key)}" ${key === value ? 'selected' : ''}>${escapeHtml(text)}</option>`).join('')}</select></div>`;

  function productModal(product) {
    const editing = Boolean(product);
    const body = `<div class="two-column">${field('รหัสสินค้า', 'code', product?.code || '', 'text', { required: true })}${field('ชื่อสินค้า', 'name', product?.name || '', 'text', { required: true })}</div>
      <div class="two-column">${field('หมวดหมู่', 'category', product?.category || '', 'text', { required: true })}${field('ราคาขาย (บาท)', 'price', product?.price ?? '', 'number', { required: true, min: 0, step: '0.01' })}</div>
      <div class="two-column">${field('หน่วยนับ', 'unit', product?.unit || 'ชิ้น', 'text', { required: true })}${field('Emoji แทนสินค้า', 'icon', product?.icon || '◈', 'text', { required: true, maxLength: 4 })}</div>`;
    openModal(editing ? 'แก้ไขสินค้า' : 'เพิ่มสินค้าใหม่', 'กรอกข้อมูลสินค้าและราคาขาย', body, 'product-save');
    document.getElementById('modalRoot').dataset.id = product?.id || '';
  }

  function lotModal(lot) {
    const editing = Boolean(lot);
    const productOptions = state.products.map((product) => [product.id, `${product.name} (${product.code})`]);
    if (!productOptions.length) return toast('กรุณาสร้างสินค้าก่อนเพิ่ม Lot', true);
    const body = `<div class="two-column">${selectField('สินค้า', 'productId', productOptions, lot?.productId || productOptions[0][0])}${field('รหัส Barcode LOT', 'code', lot?.code || '', 'text', { required: true, placeholder: 'เช่น LOT-26007' })}</div>
      <div class="two-column">${field('วันหมดอายุ', 'expiry', lot?.expiry || '', 'date', { required: true })}${field('จำนวนรับเข้า', 'qty', lot?.qty ?? '', 'number', { required: true, min: 0 })}</div>
      ${field('ผู้จำหน่าย', 'supplier', lot?.supplier || '', 'text', { placeholder: 'ชื่อผู้จำหน่าย (ไม่บังคับ)' })}`;
    openModal(editing ? 'แก้ไข Lot' : 'รับสินค้าเข้า', 'ระบุวันหมดอายุเพื่อให้ระบบจัดการแบบ FEFO', body, 'lot-save');
    document.getElementById('modalRoot').dataset.id = lot?.id || '';
  }

  function userModal(user) {
    const body = `<div class="two-column">${field('ชื่อที่แสดง', 'name', user?.name || '', 'text', { required: true })}${field('ชื่อผู้ใช้', 'username', user?.username || '', 'text', { required: true })}</div>
      ${selectField('บทบาท', 'role', [['admin', 'Admin — จัดการได้ทุกอย่าง'], ['stocker', 'Stocker — จัดการสต็อก'], ['cashier', 'Cashier — คิดเงินและดูบิล']], user?.role || 'cashier')}
      ${selectField('สถานะ', 'status', [['active', 'ใช้งาน'], ['inactive', 'ปิดใช้งาน']], user?.status || 'active')}
      <span class="field-hint">บัญชีนี้เป็นข้อมูลจำลอง ยังไม่มีรหัสผ่านหรือระบบยืนยันตัวตนจริง</span>`;
    openModal(user ? 'แก้ไขผู้ใช้' : 'เพิ่มผู้ใช้', 'กำหนดบทบาทจำลองสำหรับหน้าจอระบบ', body, 'user-save');
    document.getElementById('modalRoot').dataset.id = user?.id || '';
  }

  function disposalModal(disposal) {
    const editing = Boolean(disposal);
    const lots = state.lots.filter((lot) => lot.qty > 0).map((lot) => {
      const product = productForLot(lot);
      return [lot.id, `${product?.name || 'สินค้า'} · ${lot.code} · คงเหลือ ${lot.qty}`];
    });
    if (!editing && !lots.length) return toast('ไม่มีสต็อกสำหรับตัดจ่าย', true);
    const body = `${selectField('สินค้า / Lot', 'lotId', lots, disposal?.lotId || lots[0]?.[0])}
      <div class="two-column">${field('จำนวนที่ต้องการตัด', 'qty', disposal?.qty || '', 'number', { required: true, min: 1 })}${field('เหตุผล', 'reason', disposal?.reason || '', 'text', { required: true, placeholder: 'เช่น หมดอายุ, สินค้าเสียหาย' })}</div>
      <span class="field-hint">รายการจะอยู่ในสถานะรอดำเนินการจนกว่าจะกดยืนยันตัดจ่าย</span>`;
    openModal(editing ? 'แก้ไขรายการตัดจ่าย' : 'สร้างรายการตัดจ่าย', 'เลือก Lot และจำนวนที่ต้องการนำออกจากสต็อก', body, 'disposal-save');
    document.getElementById('modalRoot').dataset.id = disposal?.id || '';
    document.getElementById('lotId').addEventListener('change', (event) => {
      const selected = state.lots.find((lot) => lot.id === event.target.value);
      document.getElementById('qty').max = selected?.qty || 0;
    });
  }

  function printSettings() {
    const width = localStorage.getItem('fefo-label-width') || '50';
    const height = localStorage.getItem('fefo-label-height') || '30';
    const body = `<div class="two-column">${field('ความกว้าง (มม.)', 'width', width, 'number', { required: true, min: 20, maxLength: 3 })}${field('ความสูง (มม.)', 'height', height, 'number', { required: true, min: 15, maxLength: 3 })}</div><p class="field-hint">กำหนดขนาดฉลากสำหรับหน้าพิมพ์บาร์โค้ด LOT</p>`;
    openModal('ขนาดฉลากบาร์โค้ด', 'ตั้งค่าขนาดกระดาษฉลาก', body, 'label-save');
  }

  function printLot(lot) {
    const product = productForLot(lot);
    const width = Number(localStorage.getItem('fefo-label-width')) || 50;
    const height = Number(localStorage.getItem('fefo-label-height')) || 30;
    openModal('พิมพ์ฉลาก Barcode LOT', `${lot.code} · ${product?.name || ''}`, `<div class="barcode-card"><img src="/api/barcode/${encodeURIComponent(lot.code)}.svg" alt="Barcode ${escapeHtml(lot.code)}"><b>${escapeHtml(product?.name || '')}</b><small>${escapeHtml(lot.code)} · หมดอายุ ${dateText(lot.expiry)}</small></div><div class="label-preview" style="width:${width}mm;max-width:100%;height:${height}mm"><small>${escapeHtml(product?.name || '')}</small><img src="/api/barcode/${encodeURIComponent(lot.code)}.svg" alt=""><small>${escapeHtml(lot.code)} · ${dateText(lot.expiry)}</small></div>`, 'print-lot-now', { submit: 'พิมพ์ฉลาก' });
    document.getElementById('modalRoot').dataset.id = lot.id;
  }

  function switchUser() {
    const body = `<div class="field"><label for="demoUser">เลือกผู้ใช้ทดลอง</label><select id="demoUser" name="userId">${state.users.filter((user) => user.status === 'active').map((user) => `<option value="${escapeHtml(user.id)}" ${user.name === state.user.name ? 'selected' : ''}>${escapeHtml(user.name)} — ${escapeHtml(roles[user.role])}</option>`).join('')}</select></div><p class="field-hint">การสลับผู้ใช้มีไว้ทดลองหน้าจอสิทธิ์เท่านั้น ไม่ใช่การเข้าสู่ระบบที่ปลอดภัย</p>`;
    openModal('เปลี่ยนผู้ใช้ทดลอง', 'เลือกบทบาทเพื่อดูหน้าจอที่เข้าถึงได้', body, 'user-switch');
  }

  function cancelBillModal(bill) {
    const body = `<p style="font-size:11px;line-height:1.7;color:var(--muted)">ยกเลิกบิล <b style="color:var(--text)">${escapeHtml(bill.id)}</b> ยอด ฿${money(bill.total)}<br>เลือกวิธีจัดการสินค้าในบิล:</p>
      ${selectField('การจัดการสต็อก', 'stockAction', [['return', 'คืนสินค้าเข้าสต็อก'], ['dispose', 'ส่งตัดจ่าย — ไม่คืนสต็อก']], 'return')}`;
    openModal('ยกเลิกบิล', 'การยกเลิกจะถูกบันทึกในประวัติการเคลื่อนไหว', body, 'bill-cancel');
    document.getElementById('modalRoot').dataset.id = bill.id;
  }

  function handleSubmit(form, action) {
    const values = Object.fromEntries(new FormData(form).entries());
    const modal = document.getElementById('modalRoot');
    const recordId = modal.dataset.id;
    if (action === 'product-save') {
      if (state.products.some((product) => product.code.toLowerCase() === values.code.trim().toLowerCase() && product.id !== recordId)) return toast('รหัสสินค้านี้ถูกใช้งานแล้ว', true);
      const record = { id: recordId || id('p'), code: values.code.trim(), name: values.name.trim(), category: values.category.trim(), price: Number(values.price), unit: values.unit.trim(), icon: values.icon.trim() || '◈' };
      if (recordId) state.products = state.products.map((product) => product.id === recordId ? record : product);
      else state.products.push(record);
      toast(recordId ? 'แก้ไขสินค้าแล้ว' : 'เพิ่มสินค้าแล้ว');
    } else if (action === 'lot-save') {
      const quantity = Number(values.qty);
      if (!/^[A-Za-z0-9._-]{1,48}$/.test(values.code.trim())) return toast('Barcode LOT ใช้ได้เฉพาะ a-z, A-Z, 0-9, จุด, ขีดกลาง และขีดล่าง (ไม่เกิน 48 ตัว)', true);
      if (state.lots.some((lot) => lot.code.toLowerCase() === values.code.trim().toLowerCase() && lot.id !== recordId)) return toast('รหัส Barcode LOT นี้ถูกใช้งานแล้ว', true);
      const record = { id: recordId || id('l'), code: values.code.trim(), productId: values.productId, expiry: values.expiry, qty: quantity, receivedAt: recordId ? state.lots.find((lot) => lot.id === recordId).receivedAt : day(), supplier: values.supplier.trim() };
      if (recordId) {
        const old = state.lots.find((lot) => lot.id === recordId);
        const diff = quantity - old.qty;
        state.lots = state.lots.map((lot) => lot.id === recordId ? record : lot);
        if (diff) addMovement('ปรับยอด', record, diff, 'แก้ไขจำนวน Lot');
      } else {
        state.lots.push(record);
        addMovement('รับเข้า', record, quantity, `รับสินค้าเข้า${record.supplier ? ` · ${record.supplier}` : ''}`);
      }
      toast(recordId ? 'แก้ไข Lot แล้ว' : 'รับสินค้าเข้าเรียบร้อย');
    } else if (action === 'user-save') {
      if (state.users.some((user) => user.username.toLowerCase() === values.username.trim().toLowerCase() && user.id !== recordId)) return toast('ชื่อผู้ใช้นี้ถูกใช้งานแล้ว', true);
      const record = { id: recordId || id('u'), name: values.name.trim(), username: values.username.trim(), role: values.role, status: values.status };
      if (recordId) state.users = state.users.map((user) => user.id === recordId ? record : user);
      else state.users.push(record);
      if (recordId && state.user.id === recordId) state.user = { id: record.id, name: record.name, role: record.role };
      toast(recordId ? 'แก้ไขผู้ใช้แล้ว' : 'เพิ่มผู้ใช้แล้ว');
    } else if (action === 'disposal-save') {
      const lot = state.lots.find((entry) => entry.id === values.lotId);
      const quantity = Number(values.qty);
      if (!lot || quantity < 1 || quantity > lot.qty) return toast('จำนวนตัดจ่ายต้องไม่เกินสต็อกคงเหลือ', true);
      const record = { id: recordId || `D-${String(state.disposalsCounter++).padStart(3, '0')}`, createdAt: recordId ? state.disposals.find((item) => item.id === recordId).createdAt : new Date().toISOString(), productId: lot.productId, lotCode: lot.code, lotId: lot.id, qty: quantity, reason: values.reason.trim(), status: 'pending', user: state.user.name };
      if (recordId) state.disposals = state.disposals.map((item) => item.id === recordId ? record : item);
      else state.disposals.unshift(record);
      toast(recordId ? 'แก้ไขรายการตัดจ่ายแล้ว' : 'สร้างรายการตัดจ่ายแล้ว');
    } else if (action === 'label-save') {
      localStorage.setItem('fefo-label-width', String(Math.min(200, Math.max(20, Number(values.width)))));
      localStorage.setItem('fefo-label-height', String(Math.min(200, Math.max(15, Number(values.height)))));
      toast('บันทึกขนาดฉลากแล้ว');
    } else if (action === 'print-lot-now') {
      const lot = state.lots.find((entry) => entry.id === recordId);
      const product = productForLot(lot || {});
      const width = Number(localStorage.getItem('fefo-label-width')) || 50;
      const height = Number(localStorage.getItem('fefo-label-height')) || 30;
      const printWindow = window.open('', '_blank', 'width=520,height=400');
      if (!printWindow) return toast('อนุญาต popup เพื่อพิมพ์ฉลากก่อน', true);
      printWindow.document.write(`<!doctype html><html><head><title>Barcode ${escapeHtml(lot.code)}</title><style>@page{size:${width}mm ${height}mm;margin:1mm}body{font-family:Arial,sans-serif;text-align:center;margin:0;padding:1mm;font-size:8pt}img{width:95%;height:${Math.max(8, height * .48)}mm;object-fit:fill}b,small{display:block;margin:1mm}</style></head><body><b>${escapeHtml(product?.name || '')}</b><img src="/api/barcode/${encodeURIComponent(lot.code)}.svg"><small>${escapeHtml(lot.code)} · Exp ${escapeHtml(lot.expiry)}</small><script>window.onload=()=>window.print()<\/script></body></html>`);
      printWindow.document.close();
    } else if (action === 'user-switch') {
      const user = state.users.find((entry) => entry.id === values.userId && entry.status === 'active');
      if (!user) return toast('ไม่พบผู้ใช้ที่เปิดใช้งาน', true);
      state.user = { id: user.id, name: user.name, role: user.role };
      activePage = 'dashboard';
    } else if (action === 'bill-cancel') {
      const bill = state.bills.find((entry) => entry.id === recordId);
      if (!bill || bill.status !== 'paid') return toast('ไม่พบบิลที่ยังไม่ถูกยกเลิก', true);
      bill.status = 'cancelled';
      bill.cancelNote = values.stockAction === 'return' ? 'คืนสต็อก' : 'ส่งตัดจ่าย';
      bill.cancelledBy = state.user.name;
      bill.items.forEach((item) => {
        const lot = state.lots.find((entry) => entry.code === item.lotCode);
        if (values.stockAction === 'return' && lot) {
          lot.qty += item.qty;
          addMovement('คืนสินค้า', lot, item.qty, `ยกเลิกบิล ${bill.id}`);
        } else {
          state.disposals.unshift({ id: `D-${String(state.disposalsCounter++).padStart(3, '0')}`, createdAt: new Date().toISOString(), productId: item.productId, lotCode: item.lotCode, qty: item.qty, reason: `ยกเลิกบิล ${bill.id} · ส่งตัดจ่าย`, status: 'done', user: state.user.name });
        }
      });
      toast('ยกเลิกบิลเรียบร้อย');
    }
    save();
    closeModal();
    render();
  }

  function addToCart(lot) {
    if (!lot || lot.qty < 1) return toast('Lot นี้ไม่มีสต็อกเหลือ', true);
    if (lot.expiry < day()) return toast('ไม่สามารถขายสินค้าหมดอายุได้', true);
    const existing = state.cart.find((item) => item.lotId === lot.id);
    if (existing) {
      if (existing.qty + 1 > lot.qty) return toast('จำนวนในตะกร้าเกินสต็อก Lot นี้', true);
      existing.qty += 1;
    } else state.cart.push({ lotId: lot.id, qty: 1 });
    save();
    render();
  }

  function checkout() {
    if (!state.cart.length) return;
    for (const item of state.cart) {
      const lot = state.lots.find((entry) => entry.id === item.lotId);
      if (!lot || lot.expiry < day() || item.qty > lot.qty) return toast(`สต็อก Lot ${lot?.code || ''} เปลี่ยนแปลง กรุณาตรวจสอบตะกร้า`, true);
    }
    const bill = { id: `B-${state.billsCounter++}`, createdAt: new Date().toISOString(), cashier: state.user.name, items: [], total: 0, status: 'paid' };
    state.cart.forEach((item) => {
      const lot = state.lots.find((entry) => entry.id === item.lotId);
      const product = productForLot(lot);
      lot.qty -= item.qty;
      bill.items.push({ productId: product.id, lotCode: lot.code, qty: item.qty, price: product.price });
      bill.total += product.price * item.qty;
      addMovement('ขายสินค้า', lot, -item.qty, `บิล ${bill.id}`);
    });
    state.bills.unshift(bill);
    state.cart = [];
    save();
    render();
    toast(`รับชำระเงินสำเร็จ · ${bill.id}`);
  }

  function exportReport() {
    const rows = [['ประเภท', 'วันที่', 'สินค้า', 'LOT', 'จำนวน', 'ผู้ทำรายการ', 'หมายเหตุ'], ...state.movements.map((item) => [
      item.type, dateText(item.createdAt, true), productById(item.productId)?.name || '', item.lotCode, item.qty, item.user, item.detail,
    ])];
    const csv = `\uFEFF${rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\r\n')}`;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    link.download = 'fefo-stock-movements.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  document.addEventListener('click', (event) => {
    const target = event.target.closest('[data-page],[data-action],.modal-backdrop');
    if (!target) return;
    if (target.dataset.page) {
      activePage = target.dataset.page;
      currentSearch = '';
      document.getElementById('sidebar').classList.remove('open');
      document.querySelector('.mobile-overlay')?.remove();
      render();
      return;
    }
    const action = target.dataset.action;
    if (target.classList.contains('modal-backdrop') && event.target !== target) return;
    if (action === 'close-modal') return closeModal();
    if (action === 'add-product') return productModal();
    if (action === 'edit-product') return productModal(state.products.find((product) => product.id === target.dataset.id));
    if (action === 'delete-product') {
      const product = productById(target.dataset.id);
      if (state.lots.some((lot) => lot.productId === product?.id)) return toast('ลบสินค้าไม่ได้ เนื่องจากมีประวัติ Lot ที่อ้างอิงสินค้าอยู่', true);
      if (window.confirm(`ลบสินค้า "${product?.name}" หรือไม่?`)) {
        state.products = state.products.filter((item) => item.id !== target.dataset.id);
        save(); render(); toast('ลบสินค้าแล้ว');
      }
    }
    if (action === 'add-lot') return lotModal();
    if (action === 'edit-lot') return lotModal(state.lots.find((lot) => lot.id === target.dataset.id));
    if (action === 'delete-lot') {
      const lot = state.lots.find((item) => item.id === target.dataset.id);
      if (lot && (lot.qty > 0 || state.bills.some((bill) => bill.items.some((item) => item.lotCode === lot.code)) || state.cart.some((item) => item.lotId === lot.id) || state.disposals.some((item) => item.lotCode === lot.code))) return toast('ลบ Lot ไม่ได้ เนื่องจากยังมีสต็อกหรือประวัติธุรกรรมอ้างอิงอยู่', true);
      if (lot && window.confirm(`ลบ Lot ${lot.code} หรือไม่?`)) {
        state.lots = state.lots.filter((item) => item.id !== lot.id);
        save(); render(); toast('ลบ Lot แล้ว');
      }
    }
    if (action === 'print-lot') return printLot(state.lots.find((lot) => lot.id === target.dataset.id));
    if (action === 'print-settings') return printSettings();
    if (action === 'add-disposal') return disposalModal();
    if (action === 'edit-disposal') return disposalModal(state.disposals.find((item) => item.id === target.dataset.id));
    if (action === 'cancel-disposal') {
      const disposal = state.disposals.find((item) => item.id === target.dataset.id);
      if (disposal?.status === 'pending' && window.confirm(`ยกเลิกรายการ ${disposal.id}?`)) {
        disposal.status = 'cancelled'; save(); render(); toast('ยกเลิกรายการแล้ว');
      }
    }
    if (action === 'complete-disposal') {
      const disposal = state.disposals.find((item) => item.id === target.dataset.id);
      const lot = state.lots.find((item) => item.id === (disposal?.lotId || '') || item.code === disposal?.lotCode);
      if (!disposal || disposal.status !== 'pending') return;
      if (!lot || lot.qty < disposal.qty) return toast('สต็อกไม่เพียงพอ กรุณาแก้ไขรายการ', true);
      if (window.confirm(`ยืนยันตัดจ่าย ${disposal.qty} ชิ้นจาก ${disposal.lotCode}?`)) {
        lot.qty -= disposal.qty;
        disposal.status = 'done';
        disposal.completedAt = new Date().toISOString();
        addMovement('ตัดจ่าย', lot, -disposal.qty, disposal.reason);
        save(); render(); toast('ยืนยันตัดจ่ายแล้ว');
      }
    }
    if (action === 'add-user') return userModal();
    if (action === 'edit-user') return userModal(state.users.find((user) => user.id === target.dataset.id));
    if (action === 'delete-user') {
      const user = state.users.find((item) => item.id === target.dataset.id);
      if (user?.id === state.user.id) return toast('ไม่สามารถลบผู้ใช้ที่กำลังใช้งานอยู่', true);
      if (user && window.confirm(`ลบผู้ใช้ ${user.name}?`)) {
        state.users = state.users.filter((item) => item.id !== user.id);
        save(); render(); toast('ลบผู้ใช้แล้ว');
      }
    }
    if (action === 'switch-user') return switchUser();
    if (action === 'pos-add-product') {
      const lot = eligibleLots(target.dataset.id)[0];
      if (!lot) return toast('ไม่มี Lot ที่พร้อมขาย', true);
      addToCart(lot);
    }
    if (action === 'cart-qty') {
      const item = state.cart[Number(target.dataset.index)];
      const lot = state.lots.find((entry) => entry.id === item?.lotId);
      const next = item?.qty + Number(target.dataset.delta);
      if (!item || next < 1) return;
      if (next > (lot?.qty || 0)) return toast('จำนวนเกินสต็อก Lot นี้', true);
      item.qty = next; save(); render();
    }
    if (action === 'cart-remove') {
      state.cart.splice(Number(target.dataset.index), 1); save(); render();
    }
    if (action === 'cart-clear') {
      state.cart = []; save(); render();
    }
    if (action === 'checkout') checkout();
    if (action === 'cancel-bill') return cancelBillModal(state.bills.find((bill) => bill.id === target.dataset.id));
    if (action === 'export') exportReport();
  });

  document.addEventListener('submit', (event) => {
    if (event.target.id !== 'modalForm') return;
    event.preventDefault();
    handleSubmit(event.target, document.getElementById('modalRoot').dataset.onSubmit);
  });
  document.addEventListener('input', (event) => {
    if (!event.target.matches('[data-search],[data-pos-search]')) return;
    const position = event.target.selectionStart;
    const selector = event.target.matches('[data-pos-search]') ? '[data-pos-search]' : '[data-search]';
    currentSearch = event.target.value;
    render();
    const next = document.querySelector(selector);
    if (next) { next.focus(); next.setSelectionRange(position, position); }
  });
  document.addEventListener('change', (event) => {
    if (event.target.id !== 'lotFilter') return;
    lotStatusFilter = event.target.value;
    render();
  });
  document.addEventListener('keydown', (event) => {
    if (event.target.id === 'posBarcode' && event.key === 'Enter') {
      event.preventDefault();
      const code = event.target.value.trim();
      const lot = state.lots.find((entry) => entry.code.toLowerCase() === code.toLowerCase());
      event.target.value = '';
      if (!lot) return toast('ไม่พบ Barcode LOT นี้ในระบบ', true);
      return addToCart(lot);
    }
    if (event.key === 'Escape') closeModal();
  });
  document.getElementById('themeToggle').addEventListener('click', () => {
    document.body.classList.toggle('dark');
    localStorage.setItem('fefo-theme', document.body.classList.contains('dark') ? 'dark' : 'light');
  });
  document.getElementById('roleSwitch').addEventListener('click', switchUser);
  document.getElementById('menuToggle').addEventListener('click', () => {
    const sidebar = document.getElementById('sidebar');
    sidebar.classList.toggle('open');
    if (sidebar.classList.contains('open')) {
      const overlay = document.createElement('div');
      overlay.className = 'mobile-overlay visible';
      overlay.addEventListener('click', () => { sidebar.classList.remove('open'); overlay.remove(); });
      document.body.append(overlay);
    } else document.querySelector('.mobile-overlay')?.remove();
  });
  if (localStorage.getItem('fefo-theme') === 'dark') document.body.classList.add('dark');
  render();
})();
