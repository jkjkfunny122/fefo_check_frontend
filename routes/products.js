const express = require('express');
const { query } = require('../lib/database');
const { paginate } = require('../lib/pagination');

const router = express.Router();

// Get all products
router.get('/', async (req, res, next) => {
  try {
    if (req.query.search !== undefined && typeof req.query.search !== 'string') {
      return res.status(400).json({ error: 'search must be a string' });
    }
    const status = req.query.status === undefined ? 'active' : req.query.status;
    if (!['active', 'inactive', 'all'].includes(status)) {
      return res.status(400).json({ error: 'status must be active, inactive or all' });
    }
    const search = (req.query.search || '').trim();
    const conditions = [];
    const params = [];
    if (status !== 'all') conditions.push(`is_active = ${status === 'active' ? 'TRUE' : 'FALSE'}`);
    if (search) {
      conditions.push('(LOCATE(LOWER(?), LOWER(product_code)) > 0 OR LOCATE(LOWER(?), LOWER(product_name)) > 0)');
      params.push(search, search);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const products = await paginate(
      `SELECT * FROM products ${where} ORDER BY product_name, id`,
      params, req.query.page
    );
    const totalProducts = Number((await query('SELECT COUNT(*) AS total FROM products WHERE is_active = TRUE'))[0].total);
    res.json({ ...products, totalProducts });
  } catch (error) {
    next(error);
  }
});

// Get product by ID
router.get('/:id', async (req, res, next) => {
  try {
    const [product] = await query(
      'SELECT * FROM products WHERE id = ?',
      [req.params.id]
    );
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }
    res.json(product);
  } catch (error) {
    next(error);
  }
});

// Create product
router.post('/', async (req, res, next) => {
  const { product_code, product_name, unit_price, unit, description } = req.body;
  
  if (!product_code || !product_name || unit_price === undefined) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    const result = await query(
      'INSERT INTO products (product_code, product_name, unit_price, unit, description) VALUES (?, ?, ?, ?, ?)',
      [product_code, product_name, unit_price, unit || null, description || null]
    );
    res.status(201).json({ id: result.insertId, ...req.body });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Product code already exists' });
    }
    next(error);
  }
});

// Update product
router.put('/:id', async (req, res, next) => {
  const { product_name, unit_price, unit, description, is_active } = req.body;
  if (is_active !== undefined && typeof is_active !== 'boolean') {
    return res.status(400).json({ error: 'is_active must be a boolean' });
  }

  try {
    await query(
      'UPDATE products SET product_name = ?, unit_price = ?, unit = ?, description = ?, is_active = COALESCE(?, is_active) WHERE id = ?',
      [product_name, unit_price, unit || null, description || null, is_active ?? null, req.params.id]
    );
    res.json({ id: req.params.id, ...req.body });
  } catch (error) {
    next(error);
  }
});

// Delete product (soft delete)
router.delete('/:id', async (req, res, next) => {
  try {
    await query(
      'UPDATE products SET is_active = FALSE WHERE id = ?',
      [req.params.id]
    );
    res.json({ id: req.params.id, message: 'Product deleted' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
