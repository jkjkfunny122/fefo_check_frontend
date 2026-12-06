function initNavigation() {
  const pages = [
    { label: 'ภาพรวม', icon: 'bi-grid', href: '/', paths: ['/', '/index.html', '/warehouse-overview.html'] },
    { label: 'รายการสินค้า', icon: 'bi-box-seam', href: '/product-list.html' },
    { label: 'จัดการ Lot', icon: 'bi-layers', href: '/lot-management.html' },
    { label: 'ระบบคิดเงิน', icon: 'bi-calculator', href: '/billing-system.html' },
    { label: 'บิลขาย', icon: 'bi-receipt', href: '/sales-invoices.html' },
    { label: 'รายการตัดจ่าย', icon: 'bi-clipboard-x', href: '/write-offs.html' },
    { label: 'ความเคลื่อนไหว', icon: 'bi-arrow-left-right', href: '/stock-movements.html' },
    { label: 'จัดการผู้ใช้', icon: 'bi-people', href: '/user-management.html' },
  ];

  const nav = document.getElementById('navigation');
  nav.innerHTML = pages.map((page) => {
    const active = (page.paths || [page.href]).includes(window.location.pathname);
    return `
      <a class="nav-item${active ? ' active' : ''}" href="${page.href}" title="${page.label}"${active ? ' aria-current="page"' : ''}>
        <span class="nav-icon"><i class="bi ${page.icon}" aria-hidden="true"></i></span><span class="nav-label">${page.label}</span>
      </a>
    `;
  }).join('') + `
    <button class="nav-item logout-button" type="button" title="ออกจากระบบ" onclick="logout()">
      <span class="nav-icon"><i class="bi bi-power" aria-hidden="true"></i></span><span class="nav-label">ออกจากระบบ</span>
    </button>
  `;

  initializeResponsiveTables();
  initSidebar();
  loadCurrentUser();
}

function initializeResponsiveTables() {
  if (typeof document.querySelectorAll !== 'function') return;

  document.querySelectorAll('.table-container table').forEach(table => {
    const headers = Array.from(table.querySelectorAll('thead tr:last-child th'), header => header.textContent.trim());
    if (headers.length === 0) return;

    const addLabels = () => {
      table.querySelectorAll('tbody tr').forEach(row => {
        Array.from(row.cells).forEach((cell, index) => {
          if (cell.colSpan > 1 || cell.hasAttribute('data-label')) return;
          if (headers[index]) cell.setAttribute('data-label', headers[index]);
        });
      });
    };

    addLabels();
    if (typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(addLabels);
    observer.observe(table, { childList: true, subtree: true });
  });
}

const SIDEBAR_COLLAPSED_KEY = 'fefo-sidebar-collapsed';

// Desktop: the menu button collapses the sidebar to icons (remembered in localStorage).
// Mobile: the same button opens the sidebar as a drawer with a dimmed overlay.
function initSidebar() {
  const appShell = document.querySelector('.app-shell');
  const sidebar = document.getElementById('sidebar');
  const menuToggle = document.getElementById('menuToggle');
  if (!appShell || !sidebar || !menuToggle) return;

  const desktopQuery = window.matchMedia('(min-width: 761px)');
  let collapsed = false;
  try {
    collapsed = localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
  } catch (error) {
    console.error('Cannot read sidebar state:', error);
  }
  let overlay = null;

  function closeDrawer() {
    sidebar.classList.remove('open');
    overlay?.remove();
    overlay = null;
  }

  function openDrawer() {
    sidebar.classList.add('open');
    overlay = document.createElement('div');
    overlay.className = 'mobile-overlay visible';
    overlay.addEventListener('click', closeDrawer);
    document.body.append(overlay);
  }

  function applyLayout() {
    const isDesktop = desktopQuery.matches;
    appShell.classList.toggle('sidebar-collapsed', isDesktop && collapsed);
    menuToggle.setAttribute('aria-label', isDesktop ? (collapsed ? 'ขยายเมนู' : 'พับเมนู') : 'เปิดเมนู');
  }

  menuToggle.addEventListener('click', () => {
    if (desktopQuery.matches) {
      collapsed = !collapsed;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? '1' : '0');
      } catch (error) {
        console.error('Cannot save sidebar state:', error);
      }
      applyLayout();
    } else if (sidebar.classList.contains('open')) {
      closeDrawer();
    } else {
      openDrawer();
    }
  });

  desktopQuery.addEventListener('change', () => {
    closeDrawer();
    applyLayout();
  });
  applyLayout();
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

