const express = require('express');
const { query, getConnection } = require('../lib/database');
const { paginate } = require('../lib/pagination');

const router = express.Router();

const STATUS_VALUES = ['pending', 'approved', 'rejected', 'returned'];

// Get all write-offs, optionally filtered by status
router.get('/', async (req, res, next) => {
  const { status, search } = req.query;
  if (status !== undefined && status !== '' && !STATUS_VALUES.includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  if (search !== undefined && (typeof search !== 'string' || search.length > 100)) {
    return res.status(400).json({ error: 'Invalid search' });
  }
  const conditions = [];
  const params = [];
  if (status) {
    conditions.push('w.status = ?');
    params.push(status);
  }
  const searchTerm = (search || '').trim();
  if (searchTerm) {
    conditions.push(`(LOCATE(LOWER(?), LOWER(CAST(w.id AS CHAR))) > 0
      OR LOCATE(LOWER(?), LOWER(COALESCE(w.writeoff_code, ''))) > 0
      OR LOCATE(LOWER(?), LOWER(p.product_name)) > 0
      OR LOCATE(LOWER(?), LOWER(l.lot_code)) > 0
      OR LOCATE(LOWER(?), LOWER(w.reason)) > 0
      OR LOCATE(LOWER(?), LOWER(COALESCE(w.notes, ''))) > 0
      OR LOCATE(LOWER(?), LOWER(u.display_name)) > 0)`);
    params.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
  }
  const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  try {
    const writeoffs = await paginate(`
      SELECT w.*, l.lot_code, p.product_name, u.display_name as user_name
      FROM writeoffs w
      JOIN lots l ON w.lot_id = l.id
      JOIN products p ON l.product_id = p.id
      JOIN users u ON w.user_id = u.id
      ${whereSql}
      ORDER BY w.created_at DESC, w.id DESC
    `, params, req.query.page);
    res.json(writeoffs);
  } catch (error) {
    next(error);
  }
});

// Get write-off totals and counts by reason
router.get('/summary', async (req, res, next) => {
  try {
    const [summary] = await query(`
      SELECT COUNT(*) AS total_count,
             COALESCE(SUM(quantity), 0) AS total_quantity,
             COALESCE(SUM(status = 'pending'), 0) AS pending_count,
             COALESCE(SUM(status = 'approved'), 0) AS approved_count
      FROM writeoffs
    `);
    const reasons = await query(`
      SELECT reason, COUNT(*) AS count
      FROM writeoffs
      GROUP BY reason
      ORDER BY count DESC, reason ASC
    `);
    res.json({
      totalCount: Number(summary.total_count),
      totalQuantity: Number(summary.total_quantity),
      pendingCount: Number(summary.pending_count),
      approvedCount: Number(summary.approved_count),
      reasons: reasons.map(row => ({ reason: row.reason, count: Number(row.count) })),
    });
  } catch (error) {
    next(error);
  }
});

// Get write-off by ID
router.get('/:id', async (req, res, next) => {
  try {
    const [writeoff] = await query(
      `SELECT w.*, l.lot_code, p.product_name, u.display_name as user_name
       FROM writeoffs w
       JOIN lots l ON w.lot_id = l.id
       JOIN products p ON l.product_id = p.id
       JOIN users u ON w.user_id = u.id
       WHERE w.id = ?`,
      [req.params.id]
    );
    if (!writeoff) {
      return res.status(404).json({ error: 'Write-off not found' });
    }
    res.json(writeoff);
  } catch (error) {
    next(error);
  }
});

// Create write-off
router.post('/', async (req, res, next) => {
  const { lot_id, reason, notes } = req.body || {};
  const allowedReasons = ['expired', 'damaged', 'other'];
  if (!Number.isSafeInteger(lot_id) || lot_id < 1 || !allowedReasons.includes(reason)
      || (notes !== undefined && (typeof notes !== 'string' || notes.length > 1000))
      || (reason === 'other' && (!notes || !notes.trim()))) {
    return res.status(400).json({ error: 'Invalid lot, reason or notes' });
  }

  try {
    const [lot] = await query('SELECT quantity FROM lots WHERE id = ?', [lot_id]);
    if (!lot) {
      return res.status(404).json({ error: 'Lot not found' });
    }
    const quantity = Number(lot.quantity);
    if (!Number.isSafeInteger(quantity) || quantity <= 0) {
      return res.status(409).json({ error: 'Lot has no quantity available for write-off' });
    }
    const [pendingWriteoff] = await query(
      `SELECT id FROM writeoffs
       WHERE lot_id = ? AND status = 'pending'
       LIMIT 1`,
      [lot_id]
    );
    if (pendingWriteoff) {
      return res.status(409).json({ error: 'This lot already has a write-off awaiting approval' });
    }

    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const writeoffCode = `WO-${dateStr}-${Math.random().toString(36).substring(7).toUpperCase()}`;

    const result = await query(
      `INSERT INTO writeoffs (writeoff_code, lot_id, quantity, reason, notes, user_id, status)
       VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
      [writeoffCode, lot_id, quantity, reason, notes?.trim() || null, req.user.id]
    );
    res.status(201).json({ id: result.insertId, writeoff_code: writeoffCode, quantity, status: 'pending' });
  } catch (error) {
    next(error);
  }
});

// Approve write-off (and deduct from stock)
router.post('/:id/approve', async (req, res, next) => {
  const connection = await getConnection();
  try {
    await connection.beginTransaction();

    const [[writeoff]] = await connection.execute(
      'SELECT * FROM writeoffs WHERE id = ? FOR UPDATE',
      [req.params.id]
    );

    if (!writeoff) {
      await connection.rollback();
      return res.status(404).json({ error: 'Write-off not found' });
    }
    if (writeoff.status !== 'pending') {
      await connection.rollback();
      return res.status(409).json({ error: 'Only pending write-offs can be approved' });
    }

    const [[lot]] = await connection.execute(
      'SELECT quantity FROM lots WHERE id = ? FOR UPDATE',
      [writeoff.lot_id]
    );
    if (!lot) {
      await connection.rollback();
      return res.status(404).json({ error: 'Lot not found' });
    }
    const quantity = Number(writeoff.quantity);
    const availableQuantity = Number(lot.quantity);
    if (!Number.isSafeInteger(quantity) || quantity <= 0
        || !Number.isSafeInteger(availableQuantity) || availableQuantity < quantity) {
      await connection.rollback();
      return res.status(409).json({ error: 'Lot does not have enough quantity for this write-off' });
    }

    await connection.execute(
      'UPDATE writeoffs SET status = ? WHERE id = ? AND status = ?',
      ['approved', req.params.id, 'pending']
    );

    const [lotUpdate] = await connection.execute(
      'UPDATE lots SET quantity = quantity - ? WHERE id = ? AND quantity >= ?',
      [quantity, writeoff.lot_id, quantity]
    );
    if (!lotUpdate.affectedRows) {
      await connection.rollback();
      return res.status(409).json({ error: 'Lot does not have enough quantity for this write-off' });
    }

    await connection.execute(
      `INSERT INTO stock_movements (lot_id, movement_type, quantity, user_id, reference_id, reference_type)
       VALUES (?, ?, ?, ?, ?, 'writeoff')`,
      [writeoff.lot_id, writeoff.reason === 'expired' ? 'expired' : 'adjustment', quantity, req.user.id, req.params.id]
    );

    await connection.commit();
    res.json({ id: req.params.id, message: 'Write-off approved' });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

// Reject write-off
router.post('/:id/reject', async (req, res, next) => {
  try {
    await query(
      'UPDATE writeoffs SET status = ? WHERE id = ?',
      ['rejected', req.params.id]
    );
    res.json({ id: req.params.id, message: 'Write-off rejected' });
  } catch (error) {
    next(error);
  }
});

// Return an approved write-off's quantity back to its lot
router.post('/:id/return-stock', async (req, res, next) => {
  if (req.user?.role === 'cashier') {
    return res.status(403).json({ error: 'Cashiers cannot return write-offs to stock' });
  }

  const connection = await getConnection();
  try {
    await connection.beginTransaction();

    const [[writeoff]] = await connection.execute(
      'SELECT * FROM writeoffs WHERE id = ? FOR UPDATE',
      [req.params.id]
    );
    if (!writeoff) {
      await connection.rollback();
      return res.status(404).json({ error: 'Write-off not found' });
    }
    if (writeoff.status !== 'approved') {
      await connection.rollback();
      return res.status(409).json({ error: 'Only approved write-offs can be returned to stock' });
    }

    await connection.execute(
      'UPDATE writeoffs SET status = ? WHERE id = ?',
      ['returned', req.params.id]
    );

    await connection.execute(
      'UPDATE lots SET quantity = quantity + ? WHERE id = ?',
      [writeoff.quantity, writeoff.lot_id]
    );

    await connection.execute(
      `INSERT INTO stock_movements (lot_id, movement_type, quantity, user_id, reference_id, reference_type, notes)
       VALUES (?, 'returned', ?, ?, ?, 'writeoff_return', ?)`,
      [writeoff.lot_id, writeoff.quantity, req.user.id, req.params.id, `คืนสต็อกจากการตัดจ่าย ${writeoff.writeoff_code}`]
    );

    await connection.commit();
    res.json({ id: req.params.id, message: 'Write-off returned to stock' });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

module.exports = router;
