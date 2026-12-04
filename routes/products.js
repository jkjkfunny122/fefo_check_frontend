const express = require('express');
const { query } = require('../lib/database');

const router = express.Router();

// Get all products
router.get('/', async (req, res, next) => {
  try {
    const products = await query(
      'SELECT * FROM products WHERE is_active = TRUE ORDER BY product_name'
    );
    res.json(products);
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
  const { product_name, unit_price, unit, description } = req.body;

  try {
    await query(
      'UPDATE products SET product_name = ?, unit_price = ?, unit = ?, description = ? WHERE id = ?',
      [product_name, unit_price, unit || null, description || null, req.params.id]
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
