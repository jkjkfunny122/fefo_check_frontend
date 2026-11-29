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
        usersLink.textContent = 'จัดการผู้ใช้';
        menu.appendChild(usersLink);
    }

    const identity = document.createElement('span');
    identity.className = 'px-3 py-2 text-xs text-slate-500';
    identity.textContent = `${user.displayName} · ${roleLabels[user.role] || user.role}`;
    menu.appendChild(identity);

    const logoutButton = document.createElement('button');
    logoutButton.type = 'button';
    logoutButton.className = 'rounded-lg border border-slate-300 px-3 py-2 text-slate-600 hover:bg-slate-100';
    logoutButton.textContent = 'ออกจากระบบ';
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
