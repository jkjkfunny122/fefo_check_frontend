const express = require('express');
const { randomInt } = require('crypto');
const { query } = require('../lib/database');
const { paginate } = require('../lib/pagination');

const router = express.Router();

// Same conditions as /summary/by-status
const STATUS_FILTERS = {
  normal: 'DATEDIFF(l.expiry_date, CURDATE()) > 3',
  expiring: 'DATEDIFF(l.expiry_date, CURDATE()) BETWEEN 0 AND 3',
  expired: 'l.expiry_date < CURDATE()',
};

// 'expired' is derived from expiry_date, so it is not a manually set status
const LOT_STATUSES = ['active', 'closed', 'damaged', 'returned'];

// Get all lots, optionally filtered by expiry status
router.get('/', async (req, res, next) => {
  const { status, lot_status: lotStatus, search } = req.query;
  if (status !== undefined && status !== '' && !Object.prototype.hasOwnProperty.call(STATUS_FILTERS, status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  if ((lotStatus !== undefined && lotStatus !== '' && !LOT_STATUSES.includes(lotStatus))
      || (search !== undefined && (typeof search !== 'string' || search.length > 100))) {
    return res.status(400).json({ error: 'Invalid lot filters' });
  }

  const conditions = [];
  const params = [];
  if (status) conditions.push(STATUS_FILTERS[status]);
  if (lotStatus) {
    conditions.push('l.status = ?');
    params.push(lotStatus);
  }
  const searchTerm = (search || '').trim();
  if (searchTerm) {
    conditions.push(`(LOCATE(LOWER(?), LOWER(l.lot_code)) > 0
      OR LOCATE(LOWER(?), LOWER(l.barcode)) > 0
      OR LOCATE(LOWER(?), LOWER(p.product_name)) > 0
      OR LOCATE(LOWER(?), LOWER(p.product_code)) > 0)`);
    params.push(searchTerm, searchTerm, searchTerm, searchTerm);
  }
  const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  try {
    const lots = await paginate(`
      SELECT l.*, p.product_name, p.product_code, p.unit_price,
             DATEDIFF(l.expiry_date, CURDATE()) AS days_until_expiry,
             DATE_FORMAT(l.expiry_date, '%Y-%m-%d') AS expiry_day
      FROM lots l
      JOIN products p ON l.product_id = p.id
      ${whereSql}
      ORDER BY l.expiry_date ASC, l.id ASC
    `, params, req.query.page);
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

// Look up a lot by its barcode or lot code (used by the POS scanner). Printed labels encode the lot code,
// while the barcode column may hold a custom value, so both are accepted; an exact barcode match wins.
router.get('/barcode/:code', async (req, res, next) => {
  try {
    const [lot] = await query(
      `SELECT l.id, l.lot_code, l.barcode, l.quantity, l.status, l.product_id,
              p.product_name, p.unit_price, p.is_active AS product_is_active,
              DATE_FORMAT(l.expiry_date, '%Y-%m-%d') AS expiry_day,
              DATEDIFF(l.expiry_date, CURDATE()) AS days_until_expiry
       FROM lots l
       JOIN products p ON l.product_id = p.id
       WHERE l.barcode = ? OR l.lot_code = ?
       ORDER BY (l.barcode = ?) DESC
       LIMIT 1`,
      [req.params.code, req.params.code, req.params.code]
    );
    if (!lot) {
      return res.status(404).json({ error: 'Lot not found' });
    }
    if (Number(lot.product_is_active) !== 1) {
      return res.status(409).json({ error: 'Product is inactive' });
    }
    res.json(lot);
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

// Returns the first lot (other than excludeId) that already uses the given value in the column
async function findDuplicateLot(column, value, excludeId = 0) {
  const rows = await query(
    `SELECT id FROM lots WHERE ${column} = ? AND id <> ? LIMIT 1`,
    [value, excludeId]
  );
  return rows.length > 0;
}

const LOT_CODE_ATTEMPTS = 5;

// Builds a code like LOT-260612-4821 from the current local date and a random 4-digit suffix
function generateLotCode(now = new Date()) {
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `LOT-${yy}${mm}${dd}-${String(randomInt(10000)).padStart(4, '0')}`;
}

// Create lot. If lot_code is omitted, the server generates one and uses it as the barcode too.
router.post('/', async (req, res, next) => {
  const { lot_code: requestedLotCode, product_id, quantity, expiry_date, batch_number, barcode } = req.body;
  const autoGenerate = !requestedLotCode;

  if (!product_id || quantity === undefined || !expiry_date) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    if (!autoGenerate && await findDuplicateLot('lot_code', requestedLotCode)) {
      return res.status(409).json({ error: 'Lot code already exists' });
    }
    if (barcode && await findDuplicateLot('barcode', barcode)) {
      return res.status(409).json({ error: 'Barcode already exists' });
    }

    let lotCode = requestedLotCode;
    let lotBarcode = barcode || null;
    let result;
    for (let attempt = 1; ; attempt++) {
      if (autoGenerate) {
        lotCode = generateLotCode();
        if (!lotBarcode) lotBarcode = lotCode;
        if (await findDuplicateLot('lot_code', lotCode)) {
          if (attempt >= LOT_CODE_ATTEMPTS) {
            return res.status(409).json({ error: 'Could not generate a unique lot code, please try again' });
          }
          continue;
        }
      }
      try {
        result = await query(
          `INSERT INTO lots (lot_code, product_id, quantity, expiry_date, batch_number, barcode)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [lotCode, product_id, quantity, expiry_date, batch_number || null, lotBarcode]
        );
        break;
      } catch (error) {
        // A concurrent request may take the generated code between the check and the insert
        if (!autoGenerate || error.code !== 'ER_DUP_ENTRY' || attempt >= LOT_CODE_ATTEMPTS) throw error;
      }
    }
    res.status(201).json({ id: result.insertId, ...req.body, lot_code: lotCode, barcode: lotBarcode });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Lot code or barcode already exists' });
    }
    next(error);
  }
});

// Update lot. lot_code, product_id and barcode are not editable.
router.put('/:id', async (req, res, next) => {
  const { quantity, expiry_date, batch_number, status } = req.body;
  if (!Number.isInteger(quantity) || quantity < 0 || !expiry_date) {
    return res.status(400).json({ error: 'Missing or invalid required fields' });
  }
  if (status !== undefined && !LOT_STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  try {
    const result = await query(
      `UPDATE lots SET quantity = ?, expiry_date = ?, batch_number = ?, status = ?
       WHERE id = ?`,
      [quantity, expiry_date, batch_number || null, status || 'active', req.params.id]
    );
    if (!result.affectedRows) {
      return res.status(404).json({ error: 'Lot not found' });
    }
    res.json({ id: req.params.id, ...req.body });
  } catch (error) {
    next(error);
  }
});

// Delete lot. Fails with 409 when invoices or write-offs still reference it.
router.delete('/:id', async (req, res, next) => {
  try {
    const result = await query('DELETE FROM lots WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) {
      return res.status(404).json({ error: 'Lot not found' });
    }
    res.json({ id: req.params.id, message: 'Lot deleted' });
  } catch (error) {
    if (error.code === 'ER_ROW_IS_REFERENCED_2') {
      return res.status(409).json({ error: 'Lot is referenced by invoices or write-offs' });
    }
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
