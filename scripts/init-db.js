#!/usr/bin/env node

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

async function initializeDatabase() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
  });

  try {
    // Create database if it doesn't exist
    const dbName = process.env.DB_NAME || 'stocklot_fefo';
    console.log(`Creating database ${dbName}...`);
    
    await connection.query(`CREATE DATABASE IF NOT EXISTS ${dbName}`);
    console.log(`Database ${dbName} created/verified`);

    // Connect to the database
    await connection.changeUser({ database: dbName });

    // Read and execute schema
    const schemaPath = path.join(__dirname, '..', 'database', 'schema.sql');
    const schema = fs.readFileSync(schemaPath, 'utf-8');

    // Split by semicolon and execute each statement
    const statements = schema.split(';').filter(stmt => stmt.trim());
    
    for (const statement of statements) {
      if (statement.trim()) {
        try {
          await connection.query(statement);
        } catch (error) {
          if (!error.message.includes('already exists') && error.code !== 'ER_DUP_KEYNAME') {
            throw error;
          }
        }
      }
    }

    console.log('Database schema created successfully');

    // Check if admin user exists, if not prompt to create one
    const [users] = await connection.query('SELECT COUNT(*) as count FROM users');
    
    if (users[0].count === 0) {
      console.log('\nNo users found. Use the bootstrap script to create an admin user:');
      console.log('  npm run bootstrap:admin');
    }

  } catch (error) {
    console.error('Error initializing database:', error.message);
    process.exit(1);
  } finally {
    await connection.end();
  }
}

initializeDatabase().then(() => {
  console.log('\n✓ Database initialization complete');
  process.exit(0);
});
