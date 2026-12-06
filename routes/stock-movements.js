const express = require('express');
const { query } = require('../lib/database');
const { paginate } = require('../lib/pagination');

const router = express.Router();

// Maps each movement_type to the in/out/adjust category shown on the page
const CATEGORY_SQL = `CASE sm.movement_type
  WHEN 'receive' THEN 'in'
  WHEN 'returned' THEN 'in'
  WHEN 'sold' THEN 'out'
  WHEN 'expired' THEN 'out'
  ELSE 'adjust'
END`;
const CATEGORY_VALUES = ['in', 'out', 'adjust'];

// Get all stock movements, optionally filtered by category
router.get('/', async (req, res, next) => {
  const { type, search } = req.query;
  if (type !== undefined && type !== '' && !CATEGORY_VALUES.includes(type)) {
    return res.status(400).json({ error: 'Invalid type' });
  }
  if (search !== undefined && (typeof search !== 'string' || search.length > 100)) {
    return res.status(400).json({ error: 'Invalid search' });
  }
  const conditions = [];
  const params = [];
  if (type) {
    conditions.push(`${CATEGORY_SQL} = ?`);
    params.push(type);
  }
  const searchTerm = (search || '').trim();
  if (searchTerm) {
    conditions.push(`(LOCATE(LOWER(?), LOWER(CAST(sm.id AS CHAR))) > 0
      OR LOCATE(LOWER(?), LOWER(sm.movement_type)) > 0
      OR LOCATE(LOWER(?), LOWER(p.product_name)) > 0
      OR LOCATE(LOWER(?), LOWER(l.lot_code)) > 0
      OR LOCATE(LOWER(?), LOWER(u.display_name)) > 0
      OR LOCATE(LOWER(?), LOWER(COALESCE(sm.notes, ''))) > 0
      OR LOCATE(LOWER(?), LOWER(CAST(sm.quantity AS CHAR))) > 0
      OR LOCATE(LOWER(?), LOWER(CASE
        WHEN ${CATEGORY_SQL} = 'in' THEN 'รับเข้า'
        WHEN ${CATEGORY_SQL} = 'out' THEN 'ส่งออก'
        ELSE 'ปรับปรุง'
      END)) > 0)`);
    params.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
  }
  const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  try {
    const movements = await paginate(`
      SELECT sm.*, ${CATEGORY_SQL} AS category, l.lot_code, p.product_name, u.display_name as user_name
      FROM stock_movements sm
      JOIN lots l ON sm.lot_id = l.id
      JOIN products p ON l.product_id = p.id
      JOIN users u ON sm.user_id = u.id
      ${whereSql}
      ORDER BY sm.created_at DESC, sm.id DESC
    `, params, req.query.page);
    res.json(movements);
  } catch (error) {
    next(error);
  }
});

// Get movement counts and quantities by category
router.get('/summary', async (req, res, next) => {
  try {
    const rows = await query(`
      SELECT category, COUNT(*) AS count, COALESCE(SUM(quantity), 0) AS total_quantity
      FROM (SELECT sm.quantity, ${CATEGORY_SQL} AS category FROM stock_movements sm) AS categorized
      GROUP BY category
    `);
    const byCategory = {};
    for (const row of rows) {
      byCategory[row.category] = { count: Number(row.count), quantity: Number(row.total_quantity) };
    }
    const get = category => byCategory[category] || { count: 0, quantity: 0 };
    const inCategory = get('in');
    const outCategory = get('out');
    const adjustCategory = get('adjust');
    res.json({
      totalCount: inCategory.count + outCategory.count + adjustCategory.count,
      inCount: inCategory.count,
      outCount: outCategory.count,
      adjustCount: adjustCategory.count,
      inQty: inCategory.quantity,
      outQty: outCategory.quantity,
      adjustQty: adjustCategory.quantity,
    });
  } catch (error) {
    next(error);
  }
});

// Get movements by lot
router.get('/lot/:lot_id', async (req, res, next) => {
  try {
    const movements = await paginate(`
      SELECT sm.*, u.display_name as user_name
      FROM stock_movements sm
      JOIN users u ON sm.user_id = u.id
      WHERE sm.lot_id = ?
      ORDER BY sm.created_at DESC, sm.id DESC
    `, [req.params.lot_id], req.query.page);
    res.json(movements);
  } catch (error) {
    next(error);
  }
});

// Get movements by user
router.get('/user/:user_id', async (req, res, next) => {
  try {
    const movements = await paginate(`
      SELECT sm.*, l.lot_code, p.product_name
      FROM stock_movements sm
      JOIN lots l ON sm.lot_id = l.id
      JOIN products p ON l.product_id = p.id
      WHERE sm.user_id = ?
      ORDER BY sm.created_at DESC, sm.id DESC
    `, [req.params.user_id], req.query.page);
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
    const summary = await paginate(`
      SELECT movement_type, COUNT(*) as count, SUM(quantity) as total_quantity
      FROM stock_movements
      GROUP BY movement_type
      ORDER BY movement_type
    `, [], req.query.page);
    res.json(summary);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
