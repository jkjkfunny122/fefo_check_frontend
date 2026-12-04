const express = require('express');
const { query } = require('../lib/database');

const router = express.Router();

// Get all stock movements
router.get('/', async (req, res, next) => {
  try {
    const movements = await query(`
      SELECT sm.*, l.lot_code, p.product_name, u.display_name as user_name
      FROM stock_movements sm
      JOIN lots l ON sm.lot_id = l.id
      JOIN products p ON l.product_id = p.id
      JOIN users u ON sm.user_id = u.id
      ORDER BY sm.created_at DESC
      LIMIT 100
    `);
    res.json(movements);
  } catch (error) {
    next(error);
  }
});

// Get movements by lot
router.get('/lot/:lot_id', async (req, res, next) => {
  try {
    const movements = await query(`
      SELECT sm.*, u.display_name as user_name
      FROM stock_movements sm
      JOIN users u ON sm.user_id = u.id
      WHERE sm.lot_id = ?
      ORDER BY sm.created_at DESC
    `, [req.params.lot_id]);
    res.json(movements);
  } catch (error) {
    next(error);
  }
});

// Get movements by user
router.get('/user/:user_id', async (req, res, next) => {
  try {
    const movements = await query(`
      SELECT sm.*, l.lot_code, p.product_name
      FROM stock_movements sm
      JOIN lots l ON sm.lot_id = l.id
      JOIN products p ON l.product_id = p.id
      WHERE sm.user_id = ?
      ORDER BY sm.created_at DESC
      LIMIT 100
    `, [req.params.user_id]);
    res.json(movements);
  } catch (error) {
    next(error);
  }
});

// Record stock movement
router.post('/', async (req, res, next) => {
  const { lot_id, movement_type, quantity, user_id, notes } = req.body;
  
  if (!lot_id || !movement_type || quantity === undefined || !user_id) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    const result = await query(
      `INSERT INTO stock_movements (lot_id, movement_type, quantity, user_id, notes)
       VALUES (?, ?, ?, ?, ?)`,
      [lot_id, movement_type, quantity, user_id, notes || null]
    );
    res.status(201).json({ id: result.insertId, ...req.body });
  } catch (error) {
    next(error);
  }
});

// Get movement summary (by type)
router.get('/summary/by-type', async (req, res, next) => {
  try {
    const summary = await query(`
      SELECT movement_type, COUNT(*) as count, SUM(quantity) as total_quantity
      FROM stock_movements
      GROUP BY movement_type
    `);
    res.json(summary);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
