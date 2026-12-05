const express = require('express');
const { query, getConnection } = require('../lib/database');
const { paginate } = require('../lib/pagination');

const router = express.Router();

// Get all invoices
router.get('/', async (req, res, next) => {
  try {
    const invoices = await paginate(`
      SELECT i.*, u.display_name as cashier_name,
             (SELECT COUNT(*) FROM invoice_items ii WHERE ii.invoice_id = i.id) AS item_count
      FROM invoices i
      JOIN users u ON i.cashier_id = u.id
      ORDER BY i.created_at DESC, i.id DESC
    `, [], req.query.page);
    res.json(invoices);
  } catch (error) {
    next(error);
  }
});

// Get sales totals for the billing summary
router.get('/summary', async (req, res, next) => {
  try {
    const [summary] = await query(`
      SELECT COALESCE(SUM(total_amount), 0) AS total_sales,
             COALESCE(SUM(CASE WHEN DATE(created_at) = CURDATE() THEN total_amount ELSE 0 END), 0) AS today_sales,
             COALESCE(SUM(CASE WHEN DATE_FORMAT(created_at, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m') THEN total_amount ELSE 0 END), 0) AS month_sales,
             COALESCE(SUM(DATE(created_at) = CURDATE()), 0) AS bills_today,
             COALESCE(SUM(DATE_FORMAT(created_at, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')), 0) AS month_bills,
             COALESCE(SUM(status = 'completed'), 0) AS paid_count,
             COUNT(*) AS total_count,
             COALESCE(AVG(total_amount), 0) AS avg_bill,
             COALESCE(MAX(total_amount), 0) AS max_bill,
             COALESCE(MIN(total_amount), 0) AS min_bill
      FROM invoices
    `);
    res.json({
      totalSales: Number(summary.total_sales),
      todaySales: Number(summary.today_sales),
      monthSales: Number(summary.month_sales),
      billsToday: Number(summary.bills_today),
      monthBills: Number(summary.month_bills),
      paidCount: Number(summary.paid_count),
      totalCount: Number(summary.total_count),
      avgBill: Number(summary.avg_bill),
      maxBill: Number(summary.max_bill),
      minBill: Number(summary.min_bill),
    });
  } catch (error) {
    next(error);
  }
});

// Get top sellers by total sales
router.get('/sellers/ranking', async (req, res, next) => {
  try {
    const rows = await query(`
      SELECT u.display_name AS seller_name,
             COUNT(*) AS bill_count,
             SUM(i.total_amount) AS total_amount
      FROM invoices i
      JOIN users u ON i.cashier_id = u.id
      GROUP BY u.id, u.display_name
      ORDER BY total_amount DESC, u.id ASC
      LIMIT 5
    `);
    res.json(rows.map(row => {
      const billCount = Number(row.bill_count);
      const totalAmount = Number(row.total_amount);
      return {
        sellerName: row.seller_name,
        billCount,
        totalAmount,
        averagePerBill: billCount > 0 ? totalAmount / billCount : 0,
      };
    }));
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

    const items = await paginate(
      `SELECT ii.*, p.product_name, l.lot_code
       FROM invoice_items ii
       JOIN products p ON ii.product_id = p.id
       JOIN lots l ON ii.lot_id = l.id
       WHERE ii.invoice_id = ?
       ORDER BY ii.id`,
      [req.params.id], req.query.page
    );

    res.json({ ...invoice, items: items.data, itemsPagination: items.pagination });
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
