const express = require('express');
const { query } = require('../lib/database');

const router = express.Router();

// Get all users
router.get('/', async (req, res, next) => {
  try {
    const users = await query(
      'SELECT id, username, display_name, role, is_active, created_at FROM users ORDER BY display_name'
    );
    res.json(users);
  } catch (error) {
    next(error);
  }
});

// Get user by ID
router.get('/:id', async (req, res, next) => {
  try {
    const [user] = await query(
      'SELECT id, username, display_name, role, is_active, created_at FROM users WHERE id = ?',
      [req.params.id]
    );
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json(user);
  } catch (error) {
    next(error);
  }
});

// Create user
router.post('/', async (req, res, next) => {
  const { username, password_hash, display_name, role = 'stocker' } = req.body;
  
  if (!username || !password_hash || !display_name) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    const result = await query(
      `INSERT INTO users (username, password_hash, display_name, role)
       VALUES (?, ?, ?, ?)`,
      [username, password_hash, display_name, role]
    );
    res.status(201).json({ id: result.insertId, username, display_name, role });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Username already exists' });
    }
    next(error);
  }
});

// Update user
router.put('/:id', async (req, res, next) => {
  const { display_name, role, is_active } = req.body;

  try {
    await query(
      `UPDATE users SET display_name = ?, role = ?, is_active = ?
       WHERE id = ?`,
      [display_name, role, is_active !== undefined ? is_active : true, req.params.id]
    );
    res.json({ id: req.params.id, ...req.body });
  } catch (error) {
    next(error);
  }
});

// Deactivate user (soft delete)
router.delete('/:id', async (req, res, next) => {
  try {
    await query(
      'UPDATE users SET is_active = FALSE WHERE id = ?',
      [req.params.id]
    );
    res.json({ id: req.params.id, message: 'User deactivated' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
