#!/usr/bin/env node

require('dotenv').config();
const crypto = require('crypto');
const readline = require('readline');
const mysql = require('mysql2/promise');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function question(prompt) {
  return new Promise((resolve) => {
    rl.question(prompt, resolve);
  });
}

function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

async function createAdminUser() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'stocklot_fefo',
  });

  try {
    const username = process.env.BOOTSTRAP_ADMIN_USERNAME || 
                    await question('Admin username: ');
    const password = process.env.BOOTSTRAP_ADMIN_PASSWORD || 
                    await question('Admin password: ');
    const displayName = process.env.BOOTSTRAP_ADMIN_DISPLAY_NAME || 
                       await question('Admin display name (optional): ') || 'System Admin';

    if (!username || !password) {
      console.error('Username and password are required');
      process.exit(1);
    }

    const passwordHash = hashPassword(password);

    const [result] = await connection.execute(
      `INSERT INTO users (username, password_hash, display_name, role)
       VALUES (?, ?, ?, 'admin')`,
      [username, passwordHash, displayName]
    );

    console.log(`\n✓ Admin user created successfully`);
    console.log(`  Username: ${username}`);
    console.log(`  Display Name: ${displayName}`);
    console.log(`  User ID: ${result.insertId}`);

  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      console.error('Error: Username already exists');
    } else {
      console.error('Error creating admin user:', error.message);
    }
    process.exit(1);
  } finally {
    rl.close();
    await connection.end();
  }
}

createAdminUser().then(() => {
  process.exit(0);
});
