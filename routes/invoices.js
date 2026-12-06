const express = require('express');
const { query, getConnection } = require('../lib/database');
const { paginate } = require('../lib/pagination');

const router = express.Router();
const PAYMENT_METHODS = ['cash', 'transfer', 'card'];

// Get all invoices
router.get('/', async (req, res, next) => {
  const { search, status, payment_method: paymentMethod } = req.query;
  if ((search !== undefined && (typeof search !== 'string' || search.length > 100))
      || (status !== undefined && status !== '' && !['completed', 'cancelled'].includes(status))
      || (paymentMethod !== undefined && paymentMethod !== '' && !PAYMENT_METHODS.includes(paymentMethod))) {
    return res.status(400).json({ error: 'Invalid invoice filters' });
  }

  const conditions = [];
  const params = [];
  const searchTerm = (search || '').trim();
  if (searchTerm) {
    conditions.push(`(LOCATE(LOWER(?), LOWER(i.invoice_number)) > 0
      OR LOCATE(LOWER(?), LOWER(u.display_name)) > 0)`);
    params.push(searchTerm, searchTerm);
  }
  if (status) {
    conditions.push('i.status = ?');
    params.push(status);
  }
  if (paymentMethod) {
    conditions.push('i.payment_method = ?');
    params.push(paymentMethod);
  }
  const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  try {
    const invoices = await paginate(`
      SELECT i.*, u.display_name as cashier_name,
             (SELECT COUNT(*) FROM invoice_items ii WHERE ii.invoice_id = i.id) AS item_count
      FROM invoices i
      JOIN users u ON i.cashier_id = u.id
      ${whereSql}
      ORDER BY i.created_at DESC, i.id DESC
    `, params, req.query.page);
    res.json(invoices);
  } catch (error) {
    next(error);
  }
});

// Get sales totals for the billing summary. Cancelled bills are excluded so they do not count as sales.
router.get('/summary', async (req, res, next) => {
  try {
    const [summary] = await query(`
      SELECT COALESCE(SUM(total_amount), 0) AS total_sales,
             COALESCE(SUM(CASE WHEN DATE(created_at) = CURDATE() THEN total_amount ELSE 0 END), 0) AS today_sales,
             COALESCE(SUM(CASE WHEN DATE_FORMAT(created_at, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m') THEN total_amount ELSE 0 END), 0) AS month_sales,
             COALESCE(SUM(DATE(created_at) = CURDATE()), 0) AS bills_today,
             COALESCE(SUM(DATE_FORMAT(created_at, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')), 0) AS month_bills,
             COUNT(*) AS paid_count,
             COUNT(*) AS total_count,
             COALESCE(AVG(total_amount), 0) AS avg_bill,
             COALESCE(MAX(total_amount), 0) AS max_bill,
             COALESCE(MIN(total_amount), 0) AS min_bill
      FROM invoices
      WHERE status = 'completed'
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
      WHERE i.status = 'completed'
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

// Error that is returned to the client with the given status
function saleError(status, message) {
  return Object.assign(new Error(message), { status });
}

router.post('/', async (req, res, next) => {
  const { items, payment_method, notes } = req.body;
  const cashierId = req.user.id;
  
  if (!Array.isArray(items) || items.length === 0 || !PAYMENT_METHODS.includes(payment_method)) {
    return res.status(400).json({ error: 'Missing or invalid required fields' });
  }

  // Merge repeated lots so each lot is checked once against its stock
  const quantities = new Map();
  for (const item of items) {
    const lotId = Number(item.lot_id);
    const quantity = Number(item.quantity);
    if (!Number.isInteger(lotId) || lotId <= 0 || !Number.isInteger(quantity) || quantity <= 0) {
      return res.status(400).json({ error: 'Invalid item' });
    }
    quantities.set(lotId, (quantities.get(lotId) || 0) + quantity);
  }

  const connection = await getConnection();
  try {
    await connection.beginTransaction();

    // Generate invoice number
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const invoiceNumber = `INV-${dateStr}-${Math.random().toString(36).substring(7).toUpperCase()}`;

    // Lock each lot and price it from the database, never from the client
    const lines = [];
    let totalAmount = 0;
    for (const [lotId, quantity] of quantities) {
      const [rows] = await connection.execute(
        `SELECT l.id, l.product_id, l.quantity, l.status, p.is_active AS product_is_active,
                (l.expiry_date < CURDATE()) AS is_expired, p.unit_price
         FROM lots l
         JOIN products p ON l.product_id = p.id
         WHERE l.id = ?
         FOR UPDATE`,
        [lotId]
      );
      const lot = rows[0];
      if (!lot) throw saleError(404, 'Lot not found');
      if (Number(lot.product_is_active) !== 1) throw saleError(409, 'Product is inactive');
      if (lot.status !== 'active' || lot.is_expired) throw saleError(409, 'Lot cannot be sold');
      if (lot.quantity < quantity) throw saleError(409, 'Insufficient stock');

      const unitPrice = Number(lot.unit_price);
      const lineTotal = Math.round(unitPrice * quantity * 100) / 100;
      totalAmount += lineTotal;
      lines.push({ lotId, productId: lot.product_id, quantity, unitPrice, lineTotal });
    }
    totalAmount = Math.round(totalAmount * 100) / 100;

    // Insert invoice
    const [result] = await connection.execute(
      `INSERT INTO invoices (invoice_number, cashier_id, total_amount, payment_method, notes)
       VALUES (?, ?, ?, ?, ?)`,
      [invoiceNumber, cashierId, totalAmount, payment_method, notes || null]
    );
    const invoiceId = result.insertId;

    // Insert invoice items and update lot quantities
    for (const line of lines) {
      await connection.execute(
        `INSERT INTO invoice_items (invoice_id, lot_id, product_id, quantity, unit_price, line_total)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [invoiceId, line.lotId, line.productId, line.quantity, line.unitPrice, line.lineTotal]
      );

      // Update lot quantity
      await connection.execute(
        `UPDATE lots SET quantity = quantity - ? WHERE id = ?`,
        [line.quantity, line.lotId]
      );

      // Record stock movement
      await connection.execute(
        `INSERT INTO stock_movements (lot_id, movement_type, quantity, user_id, reference_id, reference_type, notes)
         VALUES (?, 'sold', ?, ?, ?, 'invoice', ?)`,
        [line.lotId, line.quantity, cashierId, invoiceId, `ขายสินค้าตามบิล ${invoiceNumber}`]
      );
    }

    await connection.commit();
    res.status(201).json({ id: invoiceId, invoice_number: invoiceNumber, total_amount: totalAmount });
  } catch (error) {
    await connection.rollback();
    if (error.status) return res.status(error.status).json({ error: error.message });
    next(error);
  } finally {
    connection.release();
  }
});

// Cancel invoice. Every item must get an action: "return" puts the sold quantity back into its lot,
// "dispose" records it as a write-off. The sold quantity already left stock at sale time, so disposed
// items are stored as approved write-offs and lot quantities are not changed again.
router.post('/:id/cancel', async (req, res, next) => {
  const { items: dispositions } = req.body;
  if (!Array.isArray(dispositions) || dispositions.some(d => !d || !['return', 'dispose'].includes(d.action))) {
    return res.status(400).json({ error: 'items must be an array of { id, action: "return" | "dispose" }' });
  }
  const actionByItemId = new Map(dispositions.map(d => [String(d.id), d.action]));

  const connection = await getConnection();
  try {
    await connection.beginTransaction();

    // Lock the invoice so a repeated cancel cannot return the same stock twice
    const [invoices] = await connection.execute(
      'SELECT id, invoice_number, status FROM invoices WHERE id = ? FOR UPDATE',
      [req.params.id]
    );
    const invoice = invoices[0];
    if (!invoice) throw saleError(404, 'Invoice not found');
    if (invoice.status === 'cancelled') throw saleError(409, 'Invoice already cancelled');

    // Get invoice items
    const [items] = await connection.execute(
      'SELECT * FROM invoice_items WHERE invoice_id = ?',
      [req.params.id]
    );
    if (items.length !== actionByItemId.size || items.some(item => !actionByItemId.has(String(item.id)))) {
      throw saleError(400, 'Each invoice item needs exactly one action');
    }

    // Update invoice status
    await connection.execute(
      'UPDATE invoices SET status = ? WHERE id = ?',
      ['cancelled', req.params.id]
    );

    for (const item of items) {
      if (actionByItemId.get(String(item.id)) === 'dispose') {
        const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        const writeoffCode = `WO-${dateStr}-${Math.random().toString(36).substring(7).toUpperCase()}`;
        await connection.execute(
          `INSERT INTO writeoffs (writeoff_code, lot_id, quantity, reason, notes, user_id, status)
           VALUES (?, ?, ?, 'other', ?, ?, 'approved')`,
          [writeoffCode, item.lot_id, item.quantity, `ยกเลิกบิล ${invoice.invoice_number}`, req.user.id]
        );
        continue;
      }

      // Return quantity to its lot
      await connection.execute(
        'UPDATE lots SET quantity = quantity + ? WHERE id = ?',
        [item.quantity, item.lot_id]
      );

      // Record stock movement
      await connection.execute(
        `INSERT INTO stock_movements (lot_id, movement_type, quantity, user_id, reference_id, reference_type, notes)
         VALUES (?, 'returned', ?, ?, ?, 'invoice_cancel', ?)`,
        [item.lot_id, item.quantity, req.user.id, req.params.id, `ยกเลิกบิล ${invoice.invoice_number} (คืนเข้า Lot)`]
      );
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
