document.querySelectorAll('[data-mobile-menu-toggle]').forEach(toggle => {
    const menu = document.getElementById(toggle.getAttribute('aria-controls'));
    const icon = toggle.querySelector('[data-mobile-menu-icon]');
    if (!menu || !icon) {
        console.error('Mobile navigation toggle is missing its menu or icon.');
        return;
    }

    function setMenuOpen(isOpen) {
        toggle.setAttribute('aria-expanded', String(isOpen));
        toggle.setAttribute('aria-label', isOpen ? 'ปิดเมนูนำทาง' : 'เปิดเมนูนำทาง');
        menu.classList.toggle('hidden', !isOpen);
        menu.classList.toggle('flex', isOpen);
        icon.textContent = isOpen ? '×' : '☰';
    }

    toggle.addEventListener('click', () => {
        setMenuOpen(toggle.getAttribute('aria-expanded') !== 'true');
    });

    menu.addEventListener('click', event => {
        if (event.target.closest('a')) setMenuOpen(false);
    });

    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
            setMenuOpen(false);
            toggle.focus();
        }
    });
});

const collapsibleSidebar = document.querySelector('[data-collapsible-sidebar]');
const sidebarToggle = collapsibleSidebar
    ? collapsibleSidebar.querySelector('[data-sidebar-toggle]')
    : null;
if (collapsibleSidebar && sidebarToggle) {
    function setSidebarCollapsed(isCollapsed) {
        collapsibleSidebar.classList.toggle('md:w-16', isCollapsed);
        collapsibleSidebar.classList.toggle('md:w-64', !isCollapsed);
        collapsibleSidebar.classList.toggle('md:px-2', isCollapsed);
        collapsibleSidebar.classList.toggle('md:px-4', !isCollapsed);
        collapsibleSidebar.querySelector('[data-sidebar-brand]').style.display = isCollapsed ? 'none' : '';
        collapsibleSidebar.querySelectorAll('a[href], [data-sidebar-toggle], #theme-toggle').forEach(item => {
            item.classList.toggle('md:justify-center', isCollapsed);
            item.classList.toggle('md:px-2', isCollapsed);
            item.classList.toggle('md:px-3', !isCollapsed);
        });
        collapsibleSidebar.querySelectorAll('[data-sidebar-label]').forEach(label => {
            label.classList.toggle('hidden', isCollapsed);
        });

        const isExpanded = !isCollapsed;
        sidebarToggle.setAttribute('aria-expanded', String(isExpanded));
        sidebarToggle.setAttribute('aria-label', isExpanded ? 'ย่อเมนูด้านข้าง' : 'ขยายเมนูด้านข้าง');
        sidebarToggle.setAttribute('title', isExpanded ? 'ย่อเมนูด้านข้าง' : 'ขยายเมนูด้านข้าง');
        sidebarToggle.querySelector('[data-sidebar-toggle-icon]').classList.toggle('rotate-180', !isExpanded);
    }

    sidebarToggle.addEventListener('click', () => {
        setSidebarCollapsed(sidebarToggle.getAttribute('aria-expanded') === 'true');
    });
}

const roleLabels = {
    cashier: 'แคชเชียร์',
    stocker: 'เจ้าหน้าที่คลัง',
    admin: 'ผู้ดูแลระบบ',
};
const pageRoles = {
    'index.html': ['stocker', 'admin'],
    'products.html': ['stocker', 'admin'],
    'receive.html': ['stocker', 'admin'],
    'sales.html': ['cashier', 'admin'],
    'stock-movements.html': ['stocker', 'admin'],
    'pos.html': ['cashier', 'admin'],
    'users.html': ['admin'],
};

async function loadAuthenticatedNavigation() {
    const response = await fetch('/api/auth/me');
    if (response.status === 401) {
        window.location.replace('/login.html');
        return;
    }
    if (!response.ok) {
        throw new Error(`ไม่สามารถตรวจสอบผู้ใช้ได้ (${response.status})`);
    }

    const { user } = await response.json();
    const menu = document.getElementById('primary-navigation');
    if (!menu || !user) return;

    menu.querySelectorAll('a[href]').forEach(link => {
        const page = new URL(link.href, window.location.href).pathname.split('/').pop();
        const allowedRoles = pageRoles[page];
        if (allowedRoles && !allowedRoles.includes(user.role)) {
            link.hidden = true;
            link.style.display = 'none';
        }
    });
    document.querySelectorAll('[data-roles]').forEach(element => {
        const allowedRoles = element.dataset.roles.split(',').map(role => role.trim());
        if (!allowedRoles.includes(user.role)) {
            element.hidden = true;
            element.style.display = 'none';
        }
    });

    if (user.role === 'admin' && !menu.querySelector('a[href="users.html"]')) {
        const usersLink = document.createElement('a');
        usersLink.href = 'users.html';
        usersLink.className = 'rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-100';
        if (menu.hasAttribute('data-collapsible-sidebar')) {
            usersLink.className = 'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100';
            usersLink.setAttribute('aria-label', 'จัดการผู้ใช้');
            usersLink.title = 'จัดการผู้ใช้';
            usersLink.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="h-5 w-5 shrink-0"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" /></svg><span data-sidebar-label>จัดการผู้ใช้</span>';
        } else {
            usersLink.textContent = 'จัดการผู้ใช้';
        }
        menu.appendChild(usersLink);
    }

    const identity = document.createElement('span');
    identity.className = 'px-3 py-2 text-xs text-slate-500';
    if (menu.hasAttribute('data-collapsible-sidebar')) identity.dataset.sidebarLabel = '';
    identity.textContent = `${user.displayName} · ${roleLabels[user.role] || user.role}`;
    menu.appendChild(identity);

    const logoutButton = document.createElement('button');
    logoutButton.type = 'button';
    logoutButton.className = 'rounded-lg border border-slate-300 px-3 py-2 text-slate-600 hover:bg-slate-100';
    if (menu.hasAttribute('data-collapsible-sidebar')) {
        logoutButton.className = 'flex items-center gap-3 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-600 hover:bg-slate-100';
        logoutButton.setAttribute('aria-label', 'ออกจากระบบ');
        logoutButton.title = 'ออกจากระบบ';
        logoutButton.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="h-5 w-5 shrink-0"><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></svg><span data-sidebar-label>ออกจากระบบ</span>';
    } else {
        logoutButton.textContent = 'ออกจากระบบ';
    }
    logoutButton.addEventListener('click', async () => {
        logoutButton.disabled = true;
        try {
            const logoutResponse = await fetch('/api/auth/logout', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: '{}',
            });
            if (!logoutResponse.ok) throw new Error(`ออกจากระบบไม่สำเร็จ (${logoutResponse.status})`);
            window.location.replace('/login.html');
        } catch (error) {
            console.error(error);
            logoutButton.disabled = false;
        }
    });
    menu.appendChild(logoutButton);
}

loadAuthenticatedNavigation().catch(error => console.error(error));
