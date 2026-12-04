const express = require('express');
const { query, getConnection } = require('../lib/database');

const router = express.Router();

// Get all invoices
router.get('/', async (req, res, next) => {
  try {
    const invoices = await query(`
      SELECT i.*, u.display_name as cashier_name
      FROM invoices i
      JOIN users u ON i.cashier_id = u.id
      ORDER BY i.created_at DESC
    `);
    res.json(invoices);
  } catch (error) {
    next(error);
  }
});

// Get invoice by ID
router.get('/:id', async (req, res, next) => {
  try {
    const [invoice] = await query(
      `SELECT i.*, u.display_name as cashier_name
       FROM invoices i
       JOIN users u ON i.cashier_id = u.id
       WHERE i.id = ?`,
      [req.params.id]
    );
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    const items = await query(
      `SELECT ii.*, p.product_name, l.lot_code
       FROM invoice_items ii
       JOIN products p ON ii.product_id = p.id
       JOIN lots l ON ii.lot_id = l.id
       WHERE ii.invoice_id = ?`,
      [req.params.id]
    );

    res.json({ ...invoice, items });
  } catch (error) {
    next(error);
  }
});

// Create invoice with items (transaction)
router.post('/', async (req, res, next) => {
  const { cashier_id, items, payment_method, notes } = req.body;
  
  if (!cashier_id || !items || items.length === 0) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const connection = await getConnection();
  try {
    await connection.beginTransaction();

    // Generate invoice number
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const invoiceNumber = `INV-${dateStr}-${Math.random().toString(36).substring(7).toUpperCase()}`;

    // Calculate total
    const totalAmount = items.reduce((sum, item) => sum + item.line_total, 0);

    // Insert invoice
    const [result] = await connection.execute(
      `INSERT INTO invoices (invoice_number, cashier_id, total_amount, payment_method, notes)
       VALUES (?, ?, ?, ?, ?)`,
      [invoiceNumber, cashier_id, totalAmount, payment_method || null, notes || null]
    );
    const invoiceId = result.insertId;

    // Insert invoice items and update lot quantities
    for (const item of items) {
      await connection.execute(
        `INSERT INTO invoice_items (invoice_id, lot_id, product_id, quantity, unit_price, line_total)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [invoiceId, item.lot_id, item.product_id, item.quantity, item.unit_price, item.line_total]
      );

      // Update lot quantity
      await connection.execute(
        `UPDATE lots SET quantity = quantity - ? WHERE id = ?`,
        [item.quantity, item.lot_id]
      );

      // Record stock movement
      await connection.execute(
        `INSERT INTO stock_movements (lot_id, movement_type, quantity, user_id, reference_id, reference_type)
         VALUES (?, 'sold', ?, ?, ?, 'invoice')`,
        [item.lot_id, item.quantity, cashier_id, invoiceId]
      );
    }

    await connection.commit();
    res.status(201).json({ id: invoiceId, invoice_number: invoiceNumber });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

// Cancel invoice (refund)
router.post('/:id/cancel', async (req, res, next) => {
  const { return_to_stock = true } = req.body;
  
  const connection = await getConnection();
  try {
    await connection.beginTransaction();

    // Get invoice items
    const [items] = await connection.execute(
      'SELECT * FROM invoice_items WHERE invoice_id = ?',
      [req.params.id]
    );

    // Update invoice status
    await connection.execute(
      'UPDATE invoices SET status = ? WHERE id = ?',
      ['cancelled', req.params.id]
    );

    if (return_to_stock) {
      // Return quantities to lots
      for (const item of items) {
        await connection.execute(
          'UPDATE lots SET quantity = quantity + ? WHERE id = ?',
          [item.quantity, item.lot_id]
        );

        // Record stock movement
        await connection.execute(
          `INSERT INTO stock_movements (lot_id, movement_type, quantity, user_id, reference_id, reference_type)
           VALUES (?, 'returned', ?, ?, ?, 'invoice_cancel')`,
          [item.lot_id, item.quantity, 1, req.params.id]
        );
      }
    }

    await connection.commit();
    res.json({ id: req.params.id, message: 'Invoice cancelled' });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

module.exports = router;
