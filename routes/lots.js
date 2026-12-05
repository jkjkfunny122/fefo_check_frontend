const express = require('express');
const { query } = require('../lib/database');
const { paginate } = require('../lib/pagination');

const router = express.Router();

// Same conditions as /summary/by-status
const STATUS_FILTERS = {
  normal: 'DATEDIFF(l.expiry_date, CURDATE()) > 3',
  expiring: 'DATEDIFF(l.expiry_date, CURDATE()) BETWEEN 0 AND 3',
  expired: 'l.expiry_date < CURDATE()',
};

// Get all lots, optionally filtered by expiry status
router.get('/', async (req, res, next) => {
  const { status } = req.query;
  if (status !== undefined && status !== '' && !Object.prototype.hasOwnProperty.call(STATUS_FILTERS, status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  const whereSql = status ? `WHERE ${STATUS_FILTERS[status]}` : '';

  try {
    const lots = await paginate(`
      SELECT l.*, p.product_name, p.product_code, p.unit_price,
             DATEDIFF(l.expiry_date, CURDATE()) AS days_until_expiry,
             DATE_FORMAT(l.expiry_date, '%Y-%m-%d') AS expiry_day
      FROM lots l
      JOIN products p ON l.product_id = p.id
      ${whereSql}
      ORDER BY l.expiry_date ASC, l.id ASC
    `, [], req.query.page);
    res.json(lots);
  } catch (error) {
    next(error);
  }
});

// Get counts by expiry status
router.get('/summary/by-status', async (req, res, next) => {
  try {
    const [summary] = await query(`
      SELECT COUNT(*) AS total,
             COALESCE(SUM(DATEDIFF(expiry_date, CURDATE()) > 3), 0) AS normal,
             COALESCE(SUM(DATEDIFF(expiry_date, CURDATE()) BETWEEN 0 AND 3), 0) AS expiring,
             COALESCE(SUM(expiry_date < CURDATE()), 0) AS expired
      FROM lots
    `);
    res.json({
      normal: Number(summary.normal),
      expiring: Number(summary.expiring),
      expired: Number(summary.expired),
      total: Number(summary.total),
    });
  } catch (error) {
    next(error);
  }
});

// Get lot by ID
router.get('/:id', async (req, res, next) => {
  try {
    const [lot] = await query(
      `SELECT l.*, p.product_name, p.product_code
       FROM lots l
       JOIN products p ON l.product_id = p.id
       WHERE l.id = ?`,
      [req.params.id]
    );
    if (!lot) {
      return res.status(404).json({ error: 'Lot not found' });
    }
    res.json(lot);
  } catch (error) {
    next(error);
  }
});

// Create lot
router.post('/', async (req, res, next) => {
  const { lot_code, product_id, quantity, expiry_date, batch_number, barcode } = req.body;
  
  if (!lot_code || !product_id || quantity === undefined || !expiry_date) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    const result = await query(
      `INSERT INTO lots (lot_code, product_id, quantity, expiry_date, batch_number, barcode)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [lot_code, product_id, quantity, expiry_date, batch_number || null, barcode || null]
    );
    res.status(201).json({ id: result.insertId, ...req.body });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Lot code or barcode already exists' });
    }
    next(error);
  }
});

// Update lot
router.put('/:id', async (req, res, next) => {
  const { quantity, expiry_date, batch_number, status } = req.body;

  try {
    await query(
      `UPDATE lots SET quantity = ?, expiry_date = ?, batch_number = ?, status = ?
       WHERE id = ?`,
      [quantity, expiry_date, batch_number || null, status || 'active', req.params.id]
    );
    res.json({ id: req.params.id, ...req.body });
  } catch (error) {
    next(error);
  }
});

// Get lots by product
router.get('/product/:product_id', async (req, res, next) => {
  try {
    const lots = await paginate(
      `SELECT l.*, p.product_name, p.product_code
       FROM lots l
       JOIN products p ON l.product_id = p.id
       WHERE l.product_id = ? AND l.status = 'active'
       ORDER BY l.expiry_date ASC, l.id ASC`,
      [req.params.product_id], req.query.page
    );
    res.json(lots);
  } catch (error) {
    next(error);
  }
});

// Get expired lots
router.get('/expired/list', async (req, res, next) => {
  try {
    const lots = await paginate(`
      SELECT l.*, p.product_name, p.product_code
      FROM lots l
      JOIN products p ON l.product_id = p.id
      WHERE l.expiry_date < CURDATE() AND l.status = 'active'
      ORDER BY l.expiry_date ASC, l.id ASC
    `, [], req.query.page);
    res.json(lots);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
