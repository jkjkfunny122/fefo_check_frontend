const { query } = require('./database');

const PAGE_SIZE = 10;

async function paginate(sql, params, pageValue) {
  const rawPage = pageValue === undefined ? '1' : pageValue;
  const page = typeof rawPage === 'string' && /^[1-9]\d*$/.test(rawPage) ? Number(rawPage) : NaN;
  if (!Number.isSafeInteger(page) || page > Math.floor(Number.MAX_SAFE_INTEGER / PAGE_SIZE)) {
    const error = new Error('page must be a positive integer');
    error.status = 400;
    throw error;
  }

  const [count] = await query(`SELECT COUNT(*) AS total FROM (${sql}) AS pagination_rows`, params);
  const totalItems = Number(count.total);
  const offset = (page - 1) * PAGE_SIZE;
  const data = await query(`${sql} LIMIT ${PAGE_SIZE} OFFSET ${offset}`, params);
  return {
    data,
    pagination: { page, pageSize: PAGE_SIZE, totalItems, totalPages: Math.ceil(totalItems / PAGE_SIZE) },
  };
}

module.exports = { paginate };
