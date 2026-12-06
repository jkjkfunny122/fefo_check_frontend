const express = require('express');
const { query } = require('../lib/database');
const { paginate } = require('../lib/pagination');
const { hashPassword } = require('../lib/password');
const { requireAdmin } = require('../lib/auth');

const router = express.Router();

const STATUS_VALUES = ['active', 'inactive'];
const USER_ROLES = ['admin', 'stocker', 'cashier'];
const USERNAME_MAX_LENGTH = 50;
const DISPLAY_NAME_MAX_LENGTH = 100;
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;

router.use(requireAdmin);

function parseUserId(req, res) {
  const userId = Number(req.params.id);
  if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(userId) || userId > 2147483647) {
    res.status(400).json({ error: 'Invalid user ID' });
    return null;
  }
  return userId;
}

function validUserProfile(username, displayName, role) {
  return typeof username === 'string' && username.trim().length > 0 && username.trim().length <= USERNAME_MAX_LENGTH
    && typeof displayName === 'string' && displayName.trim().length > 0 && displayName.trim().length <= DISPLAY_NAME_MAX_LENGTH
    && USER_ROLES.includes(role);
}

async function hasOtherActiveAdmin(userId) {
  const [result] = await query(
    `SELECT COUNT(*) AS total FROM users
     WHERE role = 'admin' AND is_active = TRUE AND id <> ?`,
    [userId]
  );
  return Number(result.total) > 0;
}

// Get all users, optionally filtered by status
router.get('/', async (req, res, next) => {
  const { status, search } = req.query;
  if (status !== undefined && status !== '' && !STATUS_VALUES.includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  if (search !== undefined && (typeof search !== 'string' || search.length > 100)) {
    return res.status(400).json({ error: 'Invalid search' });
  }
  const conditions = [];
  const params = [];
  if (status) {
    conditions.push('is_active = ?');
    params.push(status === 'active' ? 1 : 0);
  }
  const searchTerm = (search || '').trim();
  if (searchTerm) {
    conditions.push(`(LOCATE(LOWER(?), LOWER(CAST(id AS CHAR))) > 0
      OR LOCATE(LOWER(?), LOWER(username)) > 0
      OR LOCATE(LOWER(?), LOWER(display_name)) > 0
      OR LOCATE(LOWER(?), LOWER(role)) > 0
      OR LOCATE(LOWER(?), LOWER(CASE role
        WHEN 'admin' THEN 'ผู้ดูแลระบบ'
        WHEN 'stocker' THEN 'เจ้าหน้าที่คลัง'
        WHEN 'cashier' THEN 'แคชเชียร์'
      END)) > 0)`);
    params.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
  }
  const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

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
  const userId = parseUserId(req, res);
  if (userId === null) return;
  try {
    const [user] = await query(
      'SELECT id, username, display_name, role, is_active, created_at FROM users WHERE id = ?',
      [userId]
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
  const { username, password, display_name, role = 'stocker' } = req.body || {};
  if (!validUserProfile(username, display_name, role)
      || typeof password !== 'string'
      || password.length < PASSWORD_MIN_LENGTH
      || password.length > PASSWORD_MAX_LENGTH) {
    return res.status(400).json({ error: 'Invalid username, display name, role, or password' });
  }

  const normalizedUsername = username.trim();
  const normalizedDisplayName = display_name.trim();
  try {
    const result = await query(
      `INSERT INTO users (username, password_hash, display_name, role)
       VALUES (?, ?, ?, ?)`,
      [normalizedUsername, hashPassword(password), normalizedDisplayName, role]
    );
    res.status(201).json({
      id: result.insertId,
      username: normalizedUsername,
      display_name: normalizedDisplayName,
      role,
      is_active: true,
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Username already exists' });
    }
    next(error);
  }
});

// Update user
router.put('/:id', async (req, res, next) => {
  const userId = parseUserId(req, res);
  if (userId === null) return;
  const { username, display_name, role, is_active, password } = req.body || {};
  if (!validUserProfile(username, display_name, role) || typeof is_active !== 'boolean'
      || (password !== undefined && password !== ''
        && (typeof password !== 'string' || password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH))) {
    return res.status(400).json({ error: 'Invalid user details' });
  }

  try {
    const [existingUser] = await query(
      'SELECT id, role, is_active FROM users WHERE id = ?',
      [userId]
    );
    if (!existingUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    const isCurrentUser = Number(req.user.id) === userId;
    if (isCurrentUser && (role !== 'admin' || !is_active)) {
      return res.status(409).json({ error: 'You cannot deactivate or change the role of your own account' });
    }
    if (existingUser.role === 'admin' && existingUser.is_active && (role !== 'admin' || !is_active)
        && !await hasOtherActiveAdmin(userId)) {
      return res.status(409).json({ error: 'At least one active administrator must remain' });
    }

    const fields = ['username = ?', 'display_name = ?', 'role = ?', 'is_active = ?'];
    const params = [username.trim(), display_name.trim(), role, is_active];
    if (password) {
      fields.push('password_hash = ?');
      params.push(hashPassword(password));
    }
    params.push(userId);
    await query(
      `UPDATE users SET ${fields.join(', ')} WHERE id = ?`,
      params
    );
    if (!is_active) {
      await query(
        'UPDATE api_tokens SET is_active = FALSE WHERE user_id = ? AND name = ?',
        [userId, 'web-session']
      );
    }
    res.json({
      id: userId,
      username: username.trim(),
      display_name: display_name.trim(),
      role,
      is_active,
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Username already exists' });
    }
    next(error);
  }
});

// Deactivate user (soft delete)
router.delete('/:id', async (req, res, next) => {
  const userId = parseUserId(req, res);
  if (userId === null) return;
  try {
    const [user] = await query(
      'SELECT id, role, is_active FROM users WHERE id = ?',
      [userId]
    );
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    if (Number(req.user.id) === userId) {
      return res.status(409).json({ error: 'You cannot deactivate your own account' });
    }
    if (user.role === 'admin' && user.is_active && !await hasOtherActiveAdmin(userId)) {
      return res.status(409).json({ error: 'At least one active administrator must remain' });
    }
    await query('UPDATE users SET is_active = FALSE WHERE id = ?', [userId]);
    await query(
      'UPDATE api_tokens SET is_active = FALSE WHERE user_id = ? AND name = ?',
      [userId, 'web-session']
    );
    res.json({ id: userId, message: 'User deactivated' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
