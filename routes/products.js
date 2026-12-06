const express = require('express');
const { query } = require('../lib/database');
const { paginate } = require('../lib/pagination');

const router = express.Router();
const DEFAULT_LABEL_SIZE = { width_mm: 50, height_mm: 30 };

function getProductId(req, res) {
  const productId = Number(req.params.id);
  if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(productId) || productId > 2147483647) {
    res.status(400).json({ error: 'Invalid product ID' });
    return null;
  }
  return productId;
}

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

// Get a product's saved label size, or the shared default when it has not been customized.
router.get('/:id/label-size', async (req, res, next) => {
  const productId = getProductId(req, res);
  if (productId === null) return;

  try {
    const [labelSize] = await query(
      `SELECT p.id AS product_id, s.width_mm, s.height_mm
       FROM products p
       LEFT JOIN product_label_sizes s ON s.product_id = p.id
       WHERE p.id = ?`,
      [productId]
    );
    if (!labelSize) {
      return res.status(404).json({ error: 'Product not found' });
    }
    res.json({
      product_id: Number(labelSize.product_id),
      width_mm: labelSize.width_mm === null ? DEFAULT_LABEL_SIZE.width_mm : Number(labelSize.width_mm),
      height_mm: labelSize.height_mm === null ? DEFAULT_LABEL_SIZE.height_mm : Number(labelSize.height_mm),
      is_custom: labelSize.width_mm !== null,
    });
  } catch (error) {
    next(error);
  }
});

// Save or update a product's label size.
router.put('/:id/label-size', async (req, res, next) => {
  const productId = getProductId(req, res);
  if (productId === null) return;

  const { width_mm, height_mm } = req.body || {};
  if (!Number.isInteger(width_mm) || width_mm < 20 || width_mm > 200
      || !Number.isInteger(height_mm) || height_mm < 15 || height_mm > 200) {
    return res.status(400).json({ error: 'Label width must be 20-200 mm and height must be 15-200 mm' });
  }

  try {
    await query(
      `INSERT INTO product_label_sizes (product_id, width_mm, height_mm)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE width_mm = VALUES(width_mm), height_mm = VALUES(height_mm)`,
      [productId, width_mm, height_mm]
    );
    res.json({ product_id: productId, width_mm, height_mm, is_custom: true });
  } catch (error) {
    if (error.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(404).json({ error: 'Product not found' });
    }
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
