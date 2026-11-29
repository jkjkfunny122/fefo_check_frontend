require('dotenv').config();

const { getPool } = require('../server/database');
const { hashPassword } = require('../server/auth');

async function bootstrapAdmin() {
    const username = process.env.BOOTSTRAP_ADMIN_USERNAME;
    const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
    const displayName = process.env.BOOTSTRAP_ADMIN_DISPLAY_NAME || 'System Admin';

    if (typeof username !== 'string' || !/^[a-zA-Z0-9._-]{3,64}$/.test(username)) {
        throw new Error('BOOTSTRAP_ADMIN_USERNAME must be 3-64 characters using letters, numbers, dot, dash or underscore');
    }
    if (typeof password !== 'string' || password.length < 12 || password.length > 1024) {
        throw new Error('BOOTSTRAP_ADMIN_PASSWORD must be between 12 and 1024 characters');
    }
    if (displayName.trim().length === 0 || displayName.trim().length > 100) {
        throw new Error('BOOTSTRAP_ADMIN_DISPLAY_NAME must be between 1 and 100 characters');
    }

    const pool = getPool();
    try {
        const [rows] = await pool.execute('SELECT COUNT(*) AS user_count FROM users');
        if (Number(rows[0].user_count) > 0) {
            console.log('Bootstrap skipped: the users table already contains an account.');
            return;
        }

        const passwordHash = await hashPassword(password);
        await pool.execute(`
            INSERT INTO users (username, display_name, password_hash, role)
            VALUES (?, ?, ?, 'admin')
        `, [username.trim().toLowerCase(), displayName.trim(), passwordHash]);
        console.log(`Created the initial admin account "${username.trim().toLowerCase()}".`);
    } finally {
        await pool.end();
    }
}

bootstrapAdmin().catch((error) => {
    console.error(`Admin bootstrap failed: ${error.message}`);
    process.exitCode = 1;
});
