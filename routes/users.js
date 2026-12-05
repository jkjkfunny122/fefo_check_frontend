const express = require('express');
const { query } = require('../lib/database');
const { paginate } = require('../lib/pagination');

const router = express.Router();

const STATUS_VALUES = ['active', 'inactive'];

// Get all users, optionally filtered by status
router.get('/', async (req, res, next) => {
  const { status } = req.query;
  if (status !== undefined && status !== '' && !STATUS_VALUES.includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  const whereSql = status ? 'WHERE is_active = ?' : '';
  const params = status ? [status === 'active' ? 1 : 0] : [];

  try {
    const users = await paginate(
      `SELECT id, username, display_name, role, is_active, created_at, updated_at FROM users
       ${whereSql}
       ORDER BY display_name, id`,
      params, req.query.page
    );
    res.json(users);
  } catch (error) {
    next(error);
  }
});

// Get user counts by status and role
router.get('/summary', async (req, res, next) => {
  try {
    const [summary] = await query(`
      SELECT COUNT(*) AS total_count,
             COALESCE(SUM(is_active), 0) AS active_count,
             COALESCE(SUM(role = 'admin'), 0) AS admin_count,
             COALESCE(SUM(role = 'stocker'), 0) AS stocker_count
      FROM users
    `);
    res.json({
      totalCount: Number(summary.total_count),
      activeCount: Number(summary.active_count),
      adminCount: Number(summary.admin_count),
      stockerCount: Number(summary.stocker_count),
    });
  } catch (error) {
    next(error);
  }
});

// Get most recently updated users
router.get('/recent', async (req, res, next) => {
  try {
    const users = await query(
      `SELECT id, username, display_name, updated_at FROM users
       ORDER BY updated_at DESC, id DESC
       LIMIT 5`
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
