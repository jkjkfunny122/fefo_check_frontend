const express = require('express');
const { query, getConnection } = require('../lib/database');
const { paginate } = require('../lib/pagination');

const router = express.Router();

const STATUS_VALUES = ['pending', 'approved', 'rejected', 'returned'];

// Get all write-offs, optionally filtered by status
router.get('/', async (req, res, next) => {
  const { status } = req.query;
  if (status !== undefined && status !== '' && !STATUS_VALUES.includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  const whereSql = status ? 'WHERE w.status = ?' : '';
  const params = status ? [status] : [];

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
  const { lot_id, quantity, reason, notes, user_id } = req.body;
  
  if (!lot_id || quantity === undefined || !reason || !user_id) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const writeoffCode = `WO-${dateStr}-${Math.random().toString(36).substring(7).toUpperCase()}`;

    const result = await query(
      `INSERT INTO writeoffs (writeoff_code, lot_id, quantity, reason, notes, user_id, status)
       VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
      [writeoffCode, lot_id, quantity, reason, notes || null, user_id]
    );
    res.status(201).json({ id: result.insertId, writeoff_code: writeoffCode });
  } catch (error) {
    next(error);
  }
});

// Approve write-off (and deduct from stock)
router.post('/:id/approve', async (req, res, next) => {
  const connection = await getConnection();
  try {
    await connection.beginTransaction();

    // Get write-off details
    const [writeoff] = await connection.execute(
      'SELECT * FROM writeoffs WHERE id = ?',
      [req.params.id]
    );

    if (!writeoff) {
      await connection.rollback();
      return res.status(404).json({ error: 'Write-off not found' });
    }

    // Update write-off status
    await connection.execute(
      'UPDATE writeoffs SET status = ? WHERE id = ?',
      ['approved', req.params.id]
    );

    // Deduct from lot
    await connection.execute(
      'UPDATE lots SET quantity = quantity - ? WHERE id = ?',
      [writeoff.quantity, writeoff.lot_id]
    );

    // Record stock movement
    await connection.execute(
      `INSERT INTO stock_movements (lot_id, movement_type, quantity, user_id, reference_id, reference_type)
       VALUES (?, ?, ?, ?, ?, 'writeoff')`,
      [writeoff.lot_id, writeoff.reason === 'expired' ? 'expired' : 'adjustment', writeoff.quantity, writeoff.user_id, req.params.id]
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
