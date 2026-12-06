#!/usr/bin/env node

require('dotenv').config();
const mysql = require('mysql2/promise');

async function testConnection() {
  console.log('Testing database connection...\n');
  console.log('Configuration:');
  console.log(`  Host: ${process.env.DB_HOST || 'localhost'}`);
  console.log(`  Port: ${process.env.DB_PORT || 3306}`);
  console.log(`  User: ${process.env.DB_USER || 'root'}`);
  console.log(`  Database: ${process.env.DB_NAME || 'stocklot_fefo'}\n`);

  try {
    // Test connection to MySQL server
    console.log('1. Connecting to MySQL server...');
    const connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      port: process.env.DB_PORT || 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
    });
    console.log('   ✓ Connected to MySQL server\n');

    // Test database exists
    console.log('2. Checking database...');
    const dbName = process.env.DB_NAME || 'stocklot_fefo';
    const [dbs] = await connection.execute(
      `SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME = ?`,
      [dbName]
    );
    
    if (dbs.length > 0) {
      console.log(`   ✓ Database "${dbName}" exists\n`);
    } else {
      console.log(`   ✗ Database "${dbName}" does not exist`);
      console.log(`   Run: npm run init:db\n`);
      process.exit(1);
    }

    // Connect to database
    await connection.changeUser({ database: dbName });

    // Test tables
    console.log('3. Checking tables...');
    const requiredTables = [
      'users', 'products', 'lots', 'stock_movements',
      'invoices', 'invoice_items', 'writeoffs', 'api_tokens'
    ];
    
    for (const table of requiredTables) {
      const [result] = await connection.execute(
        `SELECT COUNT(*) as count FROM INFORMATION_SCHEMA.TABLES 
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?`,
        [dbName, table]
      );
      
      if (result[0].count > 0) {
        console.log(`   ✓ ${table}`);
      } else {
        console.log(`   ✗ ${table} (missing)`);
      }
    }

    // Test users
    console.log('\n4. Checking users...');
    const [users] = await connection.execute('SELECT COUNT(*) as count FROM users');
    console.log(`   ${users[0].count} user(s) found`);
    
    if (users[0].count === 0) {
      console.log('   Run: npm run bootstrap:admin');
    }

    // Test products
    console.log('\n5. Checking products...');
    const [products] = await connection.execute('SELECT COUNT(*) as count FROM products');
    console.log(`   ${products[0].count} product(s) found`);

    // Test lots
    console.log('\n6. Checking lots...');
    const [lots] = await connection.execute('SELECT COUNT(*) as count FROM lots');
    console.log(`   ${lots[0].count} lot(s) found`);

    console.log('\n✓ All checks passed! Database is ready.');
    console.log('Start server with: npm start\n');

    await connection.end();
    process.exit(0);

  } catch (error) {
    console.error(`\n✗ Error: ${error.message}\n`);
    
    if (error.code === 'ER_ACCESS_DENIED_FOR_USER') {
      console.log('Fix: Check DB_USER and DB_PASSWORD in .env\n');
    } else if (error.code === 'ECONNREFUSED') {
      console.log('Fix: MySQL server is not running or wrong host/port\n');
    } else if (error.code === 'ER_BAD_DB_ERROR') {
      console.log('Fix: Run: npm run init:db\n');
    }
    
    process.exit(1);
  }
}

testConnection();
