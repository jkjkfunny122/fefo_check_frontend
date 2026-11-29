require('dotenv').config();

const express = require('express');
const path = require('node:path');
const apiRouter = require('./server/api');
const {
    authenticate,
    getAuthenticatedUser,
    router: authRouter,
    validateSameOrigin,
} = require('./server/auth');

const app = express();
const publicDirectory = path.join(__dirname, 'public');
const port = Number(process.env.PORT) || 3000;
const pageRoles = {
    'index.html': ['stocker', 'admin'],
    'products.html': ['stocker', 'admin'],
    'receive.html': ['stocker', 'admin'],
    'sales.html': ['cashier', 'admin'],
    'stock-movements.html': ['stocker', 'admin'],
    'pos.html': ['cashier', 'admin'],
    'users.html': ['admin'],
};
const roleHomePages = {
    cashier: '/pos.html',
    stocker: '/index.html',
    admin: '/index.html',
};

app.use(express.json({ limit: '100kb' }));
app.use('/api/auth', authRouter);
app.use('/api', authenticate, validateSameOrigin, apiRouter);
app.use(async (request, response, next) => {
    const pagePath = request.path === '/' ? 'index.html' : path.basename(request.path);
    if (!pagePath.endsWith('.html') || pagePath === 'login.html') {
        next();
        return;
    }

    try {
        const user = await getAuthenticatedUser(request);
        if (!user) {
            response.redirect(303, '/login.html');
            return;
        }

        const allowedRoles = pageRoles[pagePath];
        if (allowedRoles && !allowedRoles.includes(user.role)) {
            response.redirect(303, roleHomePages[user.role] || '/login.html');
            return;
        }
        next();
    } catch (error) {
        next(error);
    }
});
app.use(express.static(publicDirectory));

app.use((error, request, response, next) => {
    if (response.headersSent) {
        next(error);
        return;
    }

    if (error.code === 'ER_DUP_ENTRY') {
        response.status(409).json({ error: 'ข้อมูลซ้ำในระบบ กรุณาตรวจสอบ Barcode, Order ID หรือชื่อผู้ใช้' });
        return;
    }

    if (['ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'ETIMEDOUT', 'ER_ACCESS_DENIED_ERROR', 'PROTOCOL_CONNECTION_LOST'].includes(error.code)) {
        console.error('MySQL connection failed:', error);
        response.status(503).json({ error: 'เชื่อมต่อ MySQL ไม่สำเร็จ ตรวจสอบค่า .env และการเชื่อมต่อเครือข่าย' });
        return;
    }

    const status = Number.isInteger(error.status) ? error.status : 500;
    if (status >= 500) {
        console.error('Request failed:', error);
    }

    const message = status >= 500 && !error.status
        ? 'เกิดข้อผิดพลาดภายในระบบ'
        : error.message;
    response.status(status).json({ error: message });
});

app.listen(port, '0.0.0.0', () => {
    console.log(`เว็บไซต์พร้อมใช้งานที่ http://192.168.1.116:${port}`);
});
