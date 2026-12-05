function initNavigation() {
  const pages = [
    { label: 'ภาพรวม', icon: '▦', href: '/', paths: ['/', '/index.html', '/warehouse-overview.html'] },
    { label: 'รายการสินค้า', icon: '◈', href: '/product-list.html' },
    { label: 'จัดการ Lot', icon: '▤', href: '/lot-management.html' },
    { label: 'ระบบคิดเงิน', icon: '▣', href: '/billing-system.html' },
    { label: 'บิลขาย', icon: '▧', href: '/sales-invoices.html' },
    { label: 'รายการตัดจ่าย', icon: '⇣', href: '/write-offs.html' },
    { label: 'ความเคลื่อนไหว', icon: '↔', href: '/stock-movements.html' },
    { label: 'จัดการผู้ใช้', icon: '♙', href: '/user-management.html' },
  ];

  const nav = document.getElementById('navigation');
  nav.innerHTML = pages.map((page) => {
    const active = (page.paths || [page.href]).includes(window.location.pathname);
    return `
      <a class="nav-item${active ? ' active' : ''}" href="${page.href}"${active ? ' aria-current="page"' : ''}>
        <span class="nav-icon">${page.icon}</span><span>${page.label}</span>
      </a>
    `;
  }).join('') + `
    <button class="nav-item logout-button" type="button" onclick="logout()">
      <span class="nav-icon">⏻</span><span>ออกจากระบบ</span>
    </button>
  `;

  loadCurrentUser();
}

const ROLE_LABELS = { admin: 'ผู้ดูแลระบบ', stocker: 'เจ้าหน้าที่คลัง', cashier: 'แคชเชียร์' };

async function loadCurrentUser() {
  try {
    const response = await fetch('/api/auth/me');
    if (response.status === 401) {
      window.location.href = `/login.html?next=${encodeURIComponent(window.location.pathname)}`;
      return;
    }
    const { user } = await response.json();
    const initial = user.display_name.charAt(0).toUpperCase();
    const setText = (id, text) => {
      const element = document.getElementById(id);
      if (element) element.textContent = text;
    };
    setText('userName', user.display_name);
    setText('userRole', ROLE_LABELS[user.role] || user.role);
    setText('userAvatar', initial);
    setText('topAvatar', initial);
  } catch (error) {
    console.error('Error loading current user:', error);
  }
}

async function logout() {
  await fetch('/api/auth/logout', { method: 'POST' });
  window.location.replace('/login.html');
}

