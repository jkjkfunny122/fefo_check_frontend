#!/usr/bin/env node

require('dotenv').config();
const { initializePool, closePool } = require('../lib/database');

async function seedDatabase() {
  try {
    const pool = await initializePool();
    
    console.log('🌱 Starting database seed...\n');
    
    // Clear existing data first
    console.log('🗑️  Clearing existing data...');
    try {
      await pool.query('SET FOREIGN_KEY_CHECKS=0');
      await pool.query('TRUNCATE TABLE writeoffs');
      await pool.query('TRUNCATE TABLE stock_movements');
      await pool.query('TRUNCATE TABLE invoices');
      await pool.query('TRUNCATE TABLE lots');
      await pool.query('TRUNCATE TABLE products');
      await pool.query('TRUNCATE TABLE users');
      await pool.query('SET FOREIGN_KEY_CHECKS=1');
      console.log('  ✅ Cleared existing data\n');
    } catch (clearError) {
      console.log('  ℹ️  Tables appear to be empty or clearing skipped\n');
    }

    // 1. Add Products
    console.log('📦 Adding products...');
    const products = [
      { product_code: 'FD-001', product_name: 'นมสดพาสเจอร์ไรส์', unit_price: 45.00, unit: 'ขวด', description: 'นม 1 ลิตร' },
      { product_code: 'FD-002', product_name: 'โยเกิร์ตรสธรรมชาติ', unit_price: 32.00, unit: 'ถ้วย', description: 'โยเกิร์ต 150g' },
      { product_code: 'FD-003', product_name: 'ขนมปังโฮลวีต', unit_price: 58.00, unit: 'แพ็ก', description: 'ขนมปัง 6 ชิ้น' },
      { product_code: 'FD-004', product_name: 'น้ำส้มคั้นสด', unit_price: 49.00, unit: 'ขวด', description: 'น้ำส้ม 500ml' },
      { product_code: 'FD-005', product_name: 'สลัดผักรวม', unit_price: 69.00, unit: 'กล่อง', description: 'สลัดผักสด 250g' },
      { product_code: 'FD-006', product_name: 'ไก่ทอดคีโต', unit_price: 85.00, unit: 'ชิ้น', description: 'ไก่ทอดแบบสดใหม่' },
      { product_code: 'FD-007', product_name: 'ของหวานไทย', unit_price: 125.00, unit: 'กล่อง', description: 'ชุดของหวาน 500g' },
      { product_code: 'FD-008', product_name: 'กาแฟสดดริป', unit_price: 55.00, unit: 'ซอง', description: 'กาแฟ Drip 20g' },
    ];

    for (const product of products) {
      await pool.query(
        'INSERT INTO products (product_code, product_name, unit_price, unit, description) VALUES (?, ?, ?, ?, ?)',
        [product.product_code, product.product_name, product.unit_price, product.unit, product.description]
      );
    }
    console.log(`  ✅ Added ${products.length} products\n`);

    // 2. Add Lots
    console.log('📋 Adding lots...');
    const today = new Date().toISOString().split('T')[0];
    const addDays = (d) => new Date(new Date().setDate(new Date().getDate() + d)).toISOString().split('T')[0];
    
    const lots = [
      { lot_code: 'LOT-26001', product_id: 1, quantity: 50, expiry_date: addDays(2), batch_number: 'B001' },
      { lot_code: 'LOT-26002', product_id: 1, quantity: 100, expiry_date: addDays(12), batch_number: 'B002' },
      { lot_code: 'LOT-26003', product_id: 2, quantity: 80, expiry_date: addDays(1), batch_number: 'B003' },
      { lot_code: 'LOT-26004', product_id: 3, quantity: 60, expiry_date: addDays(5), batch_number: 'B004' },
      { lot_code: 'LOT-26005', product_id: 4, quantity: 15, expiry_date: addDays(-1), batch_number: 'B005' },
      { lot_code: 'LOT-26006', product_id: 5, quantity: 35, expiry_date: addDays(3), batch_number: 'B006' },
      { lot_code: 'LOT-26007', product_id: 6, quantity: 25, expiry_date: addDays(7), batch_number: 'B007' },
      { lot_code: 'LOT-26008', product_id: 7, quantity: 15, expiry_date: addDays(30), batch_number: 'B008' },
    ];

    for (const lot of lots) {
      await pool.query(
        'INSERT INTO lots (lot_code, product_id, quantity, expiry_date, batch_number) VALUES (?, ?, ?, ?, ?)',
        [lot.lot_code, lot.product_id, lot.quantity, lot.expiry_date, lot.batch_number]
      );
    }
    console.log(`  ✅ Added ${lots.length} lots\n`);

    // 3. Add Users (create admin user first)
    console.log('👥 Adding users...');
    const crypto = require('crypto');
    const hashPassword = (pwd) => crypto.createHash('sha256').update(pwd).digest('hex');
    
    const users = [
      { username: 'admin', password_hash: hashPassword('admin123'), display_name: 'สมชาย ใจดี', role: 'admin' },
      { username: 'stocker1', password_hash: hashPassword('stocker123'), display_name: 'สุดา รักงาน', role: 'stocker' },
      { username: 'cashier1', password_hash: hashPassword('cashier123'), display_name: 'นที ซื่อบริหาร', role: 'cashier' },
    ];

    for (const user of users) {
      await pool.query(
        'INSERT INTO users (username, password_hash, display_name, role) VALUES (?, ?, ?, ?)',
        [user.username, user.password_hash, user.display_name, user.role]
      );
    }
    console.log(`  ✅ Added ${users.length} users\n`);

    // 4. Add Invoices
    console.log('💰 Adding invoices...');
    // Get user IDs (we know admin is 1, stocker is 2, cashier is 3)
    const invoices = [
      { invoice_number: 'INV-2601001', cashier_id: 1, total_amount: 182.00, payment_method: 'สด', status: 'completed', notes: 'ขายตามปกติ', created_at: today },
      { invoice_number: 'INV-2601002', cashier_id: 3, total_amount: 245.50, payment_method: 'บัตรเครดิต', status: 'completed', notes: 'ขายตามปกติ', created_at: today },
      { invoice_number: 'INV-2601003', cashier_id: 1, total_amount: 125.00, payment_method: 'โอนเงิน', status: 'completed', notes: 'ขายตามปกติ', created_at: addDays(-1) },
      { invoice_number: 'INV-2601004', cashier_id: 3, total_amount: 342.75, payment_method: 'สด', status: 'completed', notes: 'ขายตามปกติ', created_at: addDays(-1) },
      { invoice_number: 'INV-2601005', cashier_id: 3, total_amount: 198.90, payment_method: 'บัตรเครดิต', status: 'completed', notes: 'ขายตามปกติ', created_at: addDays(-2) },
      { invoice_number: 'INV-2601006', cashier_id: 1, total_amount: 456.25, payment_method: 'โอนเงิน', status: 'completed', notes: 'ขายตามปกติ', created_at: addDays(-3) },
      { invoice_number: 'INV-2601007', cashier_id: 3, total_amount: 275.00, payment_method: 'สด', status: 'completed', notes: 'ขายตามปกติ', created_at: addDays(-4) },
    ];

    for (const invoice of invoices) {
      await pool.query(
        'INSERT INTO invoices (invoice_number, cashier_id, total_amount, payment_method, status, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [invoice.invoice_number, invoice.cashier_id, invoice.total_amount, invoice.payment_method, invoice.status, invoice.notes, invoice.created_at]
      );
    }
    console.log(`  ✅ Added ${invoices.length} invoices\n`);

    // 5. Add Stock Movements
    console.log('📊 Adding stock movements...');
    const movements = [
      { lot_id: 1, movement_type: 'receive', quantity: 50, notes: 'ร่มรับสินค้า', user_id: 2, created_at: addDays(-10) },
      { lot_id: 1, movement_type: 'sold', quantity: 20, notes: 'ขายให้ร้านค้า', user_id: 3, created_at: addDays(-8) },
      { lot_id: 2, movement_type: 'receive', quantity: 100, notes: 'ร่มรับสินค้า', user_id: 2, created_at: addDays(-7) },
      { lot_id: 2, movement_type: 'sold', quantity: 30, notes: 'ขายให้ร้านค้า', user_id: 3, created_at: addDays(-5) },
      { lot_id: 3, movement_type: 'receive', quantity: 80, notes: 'ร่มรับสินค้า', user_id: 2, created_at: addDays(-6) },
      { lot_id: 4, movement_type: 'receive', quantity: 60, notes: 'ร่มรับสินค้า', user_id: 2, created_at: addDays(-4) },
      { lot_id: 5, movement_type: 'receive', quantity: 15, notes: 'ร่มรับสินค้า', user_id: 2, created_at: addDays(-2) },
    ];

    for (const movement of movements) {
      await pool.query(
        'INSERT INTO stock_movements (lot_id, movement_type, quantity, notes, user_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [movement.lot_id, movement.movement_type, movement.quantity, movement.notes, movement.user_id, movement.created_at]
      );
    }
    console.log(`  ✅ Added ${movements.length} stock movements\n`);
    console.log('⇣️  Adding writeoffs...');
    const writeoffs = [
      { writeoff_code: 'WO-001', lot_id: 5, quantity: 15, reason: 'expired', notes: 'สินค้าหมดอายุ', user_id: 1, status: 'approved', created_at: addDays(-8) },
      { writeoff_code: 'WO-002', lot_id: 3, quantity: 5, reason: 'damaged', notes: 'สินค้าเสียหาย', user_id: 2, status: 'pending', created_at: addDays(-3) },
      { writeoff_code: 'WO-003', lot_id: 2, quantity: 8, reason: 'other', notes: 'ตัวอักษรไม่ชัด', user_id: 1, status: 'approved', created_at: addDays(-10) },
      { writeoff_code: 'WO-004', lot_id: 1, quantity: 3, reason: 'damaged', notes: 'สินค้ารั่ว', user_id: 3, status: 'rejected', created_at: addDays(-5) },
      { writeoff_code: 'WO-005', lot_id: 6, quantity: 2, reason: 'damaged', notes: 'สินค้าเสียหาย', user_id: 2, status: 'pending', created_at: today },
    ];

    for (const writeoff of writeoffs) {
      await pool.query(
        'INSERT INTO writeoffs (writeoff_code, lot_id, quantity, reason, notes, user_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [writeoff.writeoff_code, writeoff.lot_id, writeoff.quantity, writeoff.reason, writeoff.notes, writeoff.user_id, writeoff.status, writeoff.created_at]
      );
    }
    console.log(`  ✅ Added ${writeoffs.length} writeoffs\n`);

    console.log('✨ Database seeding complete!\n');
    console.log('📊 Summary:');
    console.log(`   - ${products.length} products`);
    console.log(`   - ${lots.length} lots`);
    console.log(`   - ${users.length} users`);
    console.log(`   - ${invoices.length} invoices`);
    console.log(`   - ${movements.length} stock movements`);
    console.log(`   - ${writeoffs.length} writeoffs`);
    console.log('\n🚀 Ready to test the application!');
    console.log('\n👤 Test Users:');
    console.log('   - username: admin | password: admin123 (Admin)');
    console.log('   - username: stocker1 | password: stocker123 (Stocker)');
    console.log('   - username: cashier1 | password: cashier123 (Cashier)');

    await closePool();
  } catch (error) {
    console.error('❌ Error seeding database:', error.message);
    process.exit(1);
  }
}

seedDatabase();
