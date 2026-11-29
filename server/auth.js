const crypto = require('node:crypto');
const express = require('express');
const { promisify } = require('node:util');
const { getPool, withTransaction } = require('./database');

const router = express.Router();
const scrypt = promisify(crypto.scrypt);
const SESSION_COOKIE = 'fefo_session';
const SESSION_TTL_SECONDS = 8 * 60 * 60;
const PASSWORD_KEY_LENGTH = 64;
const PASSWORD_SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const VALID_ROLES = new Set(['cashier', 'stocker', 'admin']);

function requireUsername(value) {
    if (typeof value !== 'string') {
        throw new AuthError(400, 'ชื่อผู้ใช้ต้องมี 3-64 ตัวอักษร และใช้ a-z, 0-9, จุด, ขีดกลาง หรือขีดล่าง');
    }

    const username = value.trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,64}$/.test(username)) {
        throw new AuthError(400, 'ชื่อผู้ใช้ต้องมี 3-64 ตัวอักษร และใช้ a-z, 0-9, จุด, ขีดกลาง หรือขีดล่าง');
    }
    return username;
}

function requireDisplayName(value) {
    if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > 100) {
        throw new AuthError(400, 'ชื่อที่แสดงต้องมี 1-100 ตัวอักษร');
    }
    return value.trim();
}

function requirePassword(value) {
    if (typeof value !== 'string' || value.length < 12 || value.length > 1024) {
        throw new AuthError(400, 'รหัสผ่านต้องมีความยาวอย่างน้อย 12 ตัวอักษร');
    }
    return value;
}

function requireRole(value) {
    if (!VALID_ROLES.has(value)) {
        throw new AuthError(400, 'Role ต้องเป็น cashier, stocker หรือ admin');
    }
    return value;
}

function requireBoolean(value, field) {
    if (typeof value !== 'boolean') {
        throw new AuthError(400, `${field} ต้องเป็น true หรือ false`);
    }
    return value;
}

class AuthError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

async function hashPassword(password) {
    const salt = crypto.randomBytes(16);
    const key = await scrypt(password, salt, PASSWORD_KEY_LENGTH, PASSWORD_SCRYPT_OPTIONS);
    return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}

async function verifyPassword(password, storedHash) {
    if (typeof storedHash !== 'string') return false;
    const [algorithm, saltHex, keyHex] = storedHash.split('$');
    if (
        algorithm !== 'scrypt'
        || !/^[a-f0-9]{32}$/.test(saltHex || '')
        || !/^[a-f0-9]{128}$/.test(keyHex || '')
    ) {
        return false;
    }

    const expectedKey = Buffer.from(keyHex, 'hex');
    const actualKey = await scrypt(
        password,
        Buffer.from(saltHex, 'hex'),
        PASSWORD_KEY_LENGTH,
        PASSWORD_SCRYPT_OPTIONS,
    );
    return crypto.timingSafeEqual(actualKey, expectedKey);
}

function parseSessionToken(request) {
    const cookieHeader = request.headers.cookie || '';
    const cookie = cookieHeader.split(';').map(part => part.trim())
        .find(part => part.startsWith(`${SESSION_COOKIE}=`));
    if (!cookie) return null;

    const token = cookie.slice(SESSION_COOKIE.length + 1);
    return /^[a-f0-9]{64}$/.test(token) ? token : null;
}

function hashSessionToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
}

function getSessionCookie(token, maxAge = SESSION_TTL_SECONDS) {
    const attributes = [
        `${SESSION_COOKIE}=${token}`,
        'Path=/',
        'HttpOnly',
        'SameSite=Strict',
        `Max-Age=${maxAge}`,
    ];
    if (process.env.COOKIE_SECURE === 'true') attributes.push('Secure');
    return attributes.join('; ');
}

function toUserDto(row) {
    return {
        id: Number(row.user_id),
        username: row.username,
        displayName: row.display_name,
        role: row.role,
        isActive: Boolean(row.is_active),
        createdAt: row.created_at,
    };
}

async function getAuthenticatedUser(request) {
    const token = parseSessionToken(request);
    if (!token) return null;

    const [rows] = await getPool().execute(`
        SELECT u.user_id, u.username, u.display_name, u.role
        FROM auth_sessions AS s
        INNER JOIN users AS u ON u.user_id = s.user_id
        WHERE s.token_hash = ?
          AND s.expires_at > CURRENT_TIMESTAMP
          AND u.is_active = TRUE
        LIMIT 1
    `, [hashSessionToken(token)]);
    if (rows.length === 0) return null;

    const id = Number(rows[0].user_id);
    if (!Number.isSafeInteger(id)) throw new Error('Database user ID exceeds the safe integer range');
    return {
        id,
        username: rows[0].username,
        displayName: rows[0].display_name,
        role: rows[0].role,
    };
}

async function authenticate(request, response, next) {
    try {
        const user = await getAuthenticatedUser(request);
        if (!user) {
            response.status(401).json({ error: 'กรุณาเข้าสู่ระบบใหม่' });
            return;
        }

        request.user = user;
        request.sessionTokenHash = hashSessionToken(parseSessionToken(request));
        next();
    } catch (error) {
        next(error);
    }
}

function requireRoles(...roles) {
    return (request, response, next) => {
        if (!request.user) {
            response.status(401).json({ error: 'กรุณาเข้าสู่ระบบใหม่' });
            return;
        }
        if (!roles.includes(request.user.role)) {
            response.status(403).json({ error: 'ไม่มีสิทธิ์ใช้งานรายการนี้' });
            return;
        }
        next();
    };
}

function validateSameOrigin(request, response, next) {
    const origin = request.get('origin');
    if (!origin) {
        next();
        return;
    }

    try {
        if (new URL(origin).host !== request.get('host')) {
            response.status(403).json({ error: 'คำขอจากแหล่งที่มาไม่ถูกต้อง' });
            return;
        }
    } catch (error) {
        response.status(403).json({ error: 'คำขอจากแหล่งที่มาไม่ถูกต้อง' });
        return;
    }
    next();
}

function publicUserFromRequest(request) {
    return {
        id: request.user.id,
        username: request.user.username,
        displayName: request.user.displayName,
        role: request.user.role,
    };
}

router.post('/login', validateSameOrigin, async (request, response) => {
    const username = typeof request.body?.username === 'string'
        ? request.body.username.trim().toLowerCase()
        : '';
    const password = request.body?.password;
    if (!/^[a-z0-9._-]{3,64}$/.test(username) || typeof password !== 'string' || password.length > 1024) {
        response.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
        return;
    }

    const [rows] = await getPool().execute(`
        SELECT user_id, username, display_name, password_hash, role
        FROM users
        WHERE username = ? AND is_active = TRUE
        LIMIT 1
    `, [username]);
    if (rows.length === 0 || !(await verifyPassword(password, rows[0].password_hash))) {
        response.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
        return;
    }

    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashSessionToken(token);
    await getPool().execute('DELETE FROM auth_sessions WHERE expires_at <= CURRENT_TIMESTAMP');
    await getPool().execute(`
        INSERT INTO auth_sessions (user_id, token_hash, expires_at)
        VALUES (?, ?, DATE_ADD(CURRENT_TIMESTAMP, INTERVAL ? SECOND))
    `, [rows[0].user_id, tokenHash, SESSION_TTL_SECONDS]);
    response.setHeader('Set-Cookie', getSessionCookie(token));
    response.json({
        user: {
            id: Number(rows[0].user_id),
            username: rows[0].username,
            displayName: rows[0].display_name,
            role: rows[0].role,
        },
    });
});

router.post('/logout', validateSameOrigin, async (request, response) => {
    const token = parseSessionToken(request);
    if (token) {
        await getPool().execute('DELETE FROM auth_sessions WHERE token_hash = ?', [hashSessionToken(token)]);
    }
    response.setHeader('Set-Cookie', getSessionCookie('', 0));
    response.json({ message: 'ออกจากระบบแล้ว' });
});

router.get('/me', authenticate, (request, response) => {
    response.json({ user: publicUserFromRequest(request) });
});

router.get('/users', authenticate, requireRoles('admin'), async (request, response) => {
    const [rows] = await getPool().execute(`
        SELECT user_id, username, display_name, role, is_active, created_at
        FROM users
        ORDER BY display_name, username
    `);
    response.json({ items: rows.map(toUserDto) });
});

router.post('/users', authenticate, requireRoles('admin'), validateSameOrigin, async (request, response) => {
    const username = requireUsername(request.body?.username);
    const displayName = requireDisplayName(request.body?.displayName);
    const passwordHash = await hashPassword(requirePassword(request.body?.password));
    const role = requireRole(request.body?.role);
    const [result] = await getPool().execute(`
        INSERT INTO users (username, display_name, password_hash, role)
        VALUES (?, ?, ?, ?)
    `, [username, displayName, passwordHash, role]);
    response.status(201).json({
        id: Number(result.insertId),
        message: 'สร้างบัญชีผู้ใช้เรียบร้อยแล้ว',
    });
});

router.put('/users/:userId', authenticate, requireRoles('admin'), validateSameOrigin, async (request, response) => {
    const userId = Number(request.params.userId);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
        throw new AuthError(400, 'User ID ไม่ถูกต้อง');
    }

    const body = request.body || {};
    const displayName = body.displayName === undefined ? undefined : requireDisplayName(body.displayName);
    const role = body.role === undefined ? undefined : requireRole(body.role);
    const isActive = body.isActive === undefined ? undefined : requireBoolean(body.isActive, 'isActive');
    const passwordHash = body.password === undefined || body.password === ''
        ? undefined
        : await hashPassword(requirePassword(body.password));
    if ([displayName, role, isActive, passwordHash].every(value => value === undefined)) {
        throw new AuthError(400, 'ไม่มีข้อมูลที่ต้องการแก้ไข');
    }

    await withTransaction(async (connection) => {
        const [users] = await connection.execute(`
            SELECT user_id, role, is_active
            FROM users
            FOR UPDATE
        `);
        const target = users.find(user => Number(user.user_id) === userId);
        if (!target) throw new AuthError(404, 'ไม่พบบัญชีผู้ใช้');

        const nextRole = role === undefined ? target.role : role;
        const nextIsActive = isActive === undefined ? Boolean(target.is_active) : isActive;
        if (
            userId === request.user.id
            && (!nextIsActive || nextRole !== 'admin')
        ) {
            throw new AuthError(409, 'ไม่สามารถปิดใช้งานหรือเปลี่ยน Role ของบัญชีที่กำลังเข้าสู่ระบบ');
        }

        const wasActiveAdmin = target.role === 'admin' && Boolean(target.is_active);
        if (wasActiveAdmin && (nextRole !== 'admin' || !nextIsActive)) {
            const activeAdmins = users.filter(user => user.role === 'admin' && Boolean(user.is_active)).length;
            if (activeAdmins <= 1) throw new AuthError(409, 'ระบบต้องมี Admin ที่ใช้งานได้อย่างน้อย 1 บัญชี');
        }

        const fields = [];
        const values = [];
        if (displayName !== undefined) {
            fields.push('display_name = ?');
            values.push(displayName);
        }
        if (role !== undefined) {
            fields.push('role = ?');
            values.push(role);
        }
        if (isActive !== undefined) {
            fields.push('is_active = ?');
            values.push(isActive);
        }
        if (passwordHash !== undefined) {
            fields.push('password_hash = ?');
            values.push(passwordHash);
        }
        values.push(userId);
        await connection.execute(
            `UPDATE users SET ${fields.join(', ')} WHERE user_id = ?`,
            values,
        );

        if (passwordHash !== undefined || isActive === false) {
            await connection.execute(
                'DELETE FROM auth_sessions WHERE user_id = ? AND token_hash <> ?',
                [userId, request.sessionTokenHash],
            );
        }
    });

    response.json({ message: 'อัปเดตบัญชีผู้ใช้เรียบร้อยแล้ว' });
});

router.delete('/users/:userId', authenticate, requireRoles('admin'), validateSameOrigin, async (request, response) => {
    const userId = Number(request.params.userId);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
        throw new AuthError(400, 'User ID ไม่ถูกต้อง');
    }
    if (userId === request.user.id) {
        throw new AuthError(409, 'ไม่สามารถปิดใช้งานบัญชีที่กำลังเข้าสู่ระบบ');
    }

    await withTransaction(async (connection) => {
        const [users] = await connection.execute(`
            SELECT user_id, role, is_active
            FROM users
            FOR UPDATE
        `);
        const target = users.find(user => Number(user.user_id) === userId);
        if (!target) throw new AuthError(404, 'ไม่พบบัญชีผู้ใช้');

        if (target.role === 'admin' && Boolean(target.is_active)) {
            const activeAdmins = users.filter(user => user.role === 'admin' && Boolean(user.is_active)).length;
            if (activeAdmins <= 1) throw new AuthError(409, 'ระบบต้องมี Admin ที่ใช้งานได้อย่างน้อย 1 บัญชี');
        }

        await connection.execute('UPDATE users SET is_active = FALSE WHERE user_id = ?', [userId]);
        await connection.execute('DELETE FROM auth_sessions WHERE user_id = ?', [userId]);
    });

    response.json({ message: 'ปิดใช้งานบัญชีเรียบร้อยแล้ว' });
});

module.exports = {
    authenticate,
    getAuthenticatedUser,
    hashPassword,
    requireRoles,
    router,
    validateSameOrigin,
};
