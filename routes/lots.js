const express = require('express');
const { query } = require('../lib/database');

const router = express.Router();

// Get all lots
router.get('/', async (req, res, next) => {
  try {
    const lots = await query(`
      SELECT l.*, p.product_name, p.product_code, p.unit_price
      FROM lots l
      JOIN products p ON l.product_id = p.id
      ORDER BY l.expiry_date ASC
    `);
    res.json(lots);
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
    const lots = await query(
      `SELECT l.*, p.product_name, p.product_code
       FROM lots l
       JOIN products p ON l.product_id = p.id
       WHERE l.product_id = ? AND l.status = 'active'
       ORDER BY l.expiry_date ASC`,
      [req.params.product_id]
    );
    res.json(lots);
  } catch (error) {
    next(error);
  }
});

// Get expired lots
router.get('/expired/list', async (req, res, next) => {
  try {
    const lots = await query(`
      SELECT l.*, p.product_name, p.product_code
      FROM lots l
      JOIN products p ON l.product_id = p.id
      WHERE l.expiry_date < CURDATE() AND l.status = 'active'
      ORDER BY l.expiry_date ASC
    `);
    res.json(lots);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
