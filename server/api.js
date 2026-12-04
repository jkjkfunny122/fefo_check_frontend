const crypto = require('node:crypto');
const express = require('express');
const bwipjs = require('bwip-js');
const { getPool, withTransaction } = require('./database');
const { requireRoles } = require('./auth');

const router = express.Router();
const MAX_SEARCH_PAGE_SIZE = 10;
const STOCK_LOCATIONS = new Set(['BACKROOM', 'SHELF', 'QUARANTINE']);
const LOCATION_COLUMNS = {
    BACKROOM: 'backroom_qty',
    SHELF: 'shelf_qty',
    QUARANTINE: 'quarantine_qty',
};

class ApiError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function requireText(value, field, maxLength) {
    if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > maxLength) {
        throw new ApiError(400, `${field} ไม่ถูกต้อง`);
    }
    return value.trim();
}

function requirePositiveInteger(value, field) {
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
        throw new ApiError(400, `${field} ต้องเป็นจำนวนเต็มมากกว่า 0`);
    }
    return parsed;
}

function requireNonNegativeInteger(value, field) {
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 0) {
        throw new ApiError(400, `${field} ต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป`);
    }
    return parsed;
}

function requireNonZeroInteger(value, field) {
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed === 0) {
        throw new ApiError(400, `${field} ต้องเป็นจำนวนเต็มที่ไม่ใช่ 0`);
    }
    return parsed;
}

function requireStockLocation(value, field = 'ตำแหน่งสต็อก') {
    if (!STOCK_LOCATIONS.has(value)) {
        throw new ApiError(400, `${field} ต้องเป็น BACKROOM, SHELF หรือ QUARANTINE`);
    }
    return value;
}

function requireOptionalText(value, field, maxLength) {
    if (value === undefined) return undefined;
    if (value === null) return null;
    if (typeof value !== 'string' || value.trim().length > maxLength) {
        throw new ApiError(400, `${field} ต้องเป็นข้อความไม่เกิน ${maxLength} ตัวอักษร`);
    }
    return value.trim() || null;
}

function getSearchPagination(query) {
    const rawSearch = query.search === undefined ? '' : query.search;
    if (typeof rawSearch !== 'string' || rawSearch.length > 255) {
        throw new ApiError(400, 'search ต้องเป็นข้อความไม่เกิน 255 ตัวอักษร');
    }

    const rawPage = query.page === undefined ? '1' : query.page;
    const rawLimit = query.limit === undefined ? String(MAX_SEARCH_PAGE_SIZE) : query.limit;
    if (typeof rawPage !== 'string' || typeof rawLimit !== 'string') {
        throw new ApiError(400, 'page และ limit ต้องเป็นจำนวนเต็มบวก');
    }

    const page = requirePositiveInteger(rawPage, 'page');
    const limit = Math.min(requirePositiveInteger(rawLimit, 'limit'), MAX_SEARCH_PAGE_SIZE);
    const offset = (page - 1) * limit;
    if (!Number.isSafeInteger(offset)) {
        throw new ApiError(400, 'page เกินขอบเขตที่ระบบรองรับ');
    }

    const search = rawSearch.trim();
    const pattern = `%${search.replace(/[!%_]/g, '!$&')}%`;
    return { search, pattern, page, limit, offset };
}

function getPagination(query) {
    const rawPage = query.page === undefined ? '1' : query.page;
    const rawLimit = query.limit === undefined ? String(MAX_SEARCH_PAGE_SIZE) : query.limit;
    if (typeof rawPage !== 'string' || typeof rawLimit !== 'string') {
        throw new ApiError(400, 'page และ limit ต้องเป็นจำนวนเต็มบวก');
    }

    const page = requirePositiveInteger(rawPage, 'page');
    const limit = Math.min(requirePositiveInteger(rawLimit, 'limit'), MAX_SEARCH_PAGE_SIZE);
    const offset = (page - 1) * limit;
    if (!Number.isSafeInteger(offset)) {
        throw new ApiError(400, 'page เกินขอบเขตที่ระบบรองรับ');
    }

    return { page, limit, offset };
}

function getOptionalBoolean(query, field) {
    const rawValue = query[field];
    if (rawValue === undefined || rawValue === 'false') return false;
    if (rawValue === 'true') return true;
    throw new ApiError(400, `${field} ต้องเป็น true หรือ false`);
}

function toPagination(page, limit, total) {
    const totalPages = Math.ceil(total / limit);
    return {
        page,
        limit,
        total,
        totalPages,
        hasPreviousPage: page > 1,
        hasNextPage: page < totalPages,
    };
}

function requireDate(value, field) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        throw new ApiError(400, `${field} ต้องอยู่ในรูปแบบ YYYY-MM-DD`);
    }

    const date = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
        throw new ApiError(400, `${field} ไม่ใช่วันที่ที่ถูกต้อง`);
    }
    return value;
}

function toSafeNumber(value, field) {
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed)) {
        throw new Error(`Database value for ${field} exceeds the safe integer range`);
    }
    return parsed;
}

function toLotDto(row) {
    return {
        id: toSafeNumber(row.lot_id, 'lot_id'),
        lotCode: row.lot_code,
        barcode: row.barcode,
        name: row.product_name,
        receiveDate: row.receive_date,
        expiryDate: row.expiry_date,
        boxes: toSafeNumber(row.boxes, 'boxes'),
        itemsPerBox: toSafeNumber(row.items_per_box, 'items_per_box'),
        totalQty: toSafeNumber(row.received_qty, 'received_qty'),
        remainingQty: toSafeNumber(row.remaining_qty, 'remaining_qty'),
        shelfQty: toSafeNumber(row.shelf_qty, 'shelf_qty'),
        backroomQty: toSafeNumber(row.backroom_qty, 'backroom_qty'),
        quarantineQty: toSafeNumber(row.quarantine_qty, 'quarantine_qty'),
        isArchived: row.archived_at !== null,
    };
}

router.get('/health', requireRoles('cashier', 'stocker', 'admin'), async (request, response) => {
    await getPool().query('SELECT 1');
    response.json({ status: 'ok', database: 'connected' });
});

router.get('/dashboard/summary', requireRoles('stocker', 'admin'), async (request, response) => {
    const [rows] = await getPool().execute(`
        SELECT (
                   SELECT COUNT(DISTINCT p.product_id)
                   FROM products AS p
                   INNER JOIN stock_lots AS l ON l.product_id = p.product_id
                   WHERE p.is_active = TRUE AND p.archived_at IS NULL
                     AND l.archived_at IS NULL AND l.shelf_qty > 0
                     AND l.expiry_date >= CURRENT_DATE
               ) AS active_products,
               (
                   SELECT COALESCE(SUM(l.shelf_qty), 0)
                   FROM stock_lots AS l
                   INNER JOIN products AS p ON p.product_id = l.product_id
                   WHERE p.is_active = TRUE AND p.archived_at IS NULL
                     AND l.archived_at IS NULL AND l.expiry_date >= CURRENT_DATE
               ) AS sellable_qty,
               (
                   SELECT COUNT(*)
                   FROM stock_lots AS l
                   INNER JOIN products AS p ON p.product_id = l.product_id
                   WHERE l.archived_at IS NULL AND p.archived_at IS NULL
                     AND l.remaining_qty > 0
                     AND l.expiry_date >= CURRENT_DATE
                     AND l.expiry_date <= DATE_ADD(CURRENT_DATE, INTERVAL 30 DAY)
               ) AS near_expiry_lots,
               (
                   SELECT COUNT(*)
                   FROM stock_lots AS l
                   INNER JOIN products AS p ON p.product_id = l.product_id
                   WHERE l.archived_at IS NULL AND p.archived_at IS NULL
                     AND l.remaining_qty > 0 AND l.expiry_date < CURRENT_DATE
               ) AS expired_lots
    `);

    response.json({
        activeProducts: toSafeNumber(rows[0].active_products, 'active_products'),
        sellableQty: toSafeNumber(rows[0].sellable_qty, 'sellable_qty'),
        nearExpiryLots: toSafeNumber(rows[0].near_expiry_lots, 'near_expiry_lots'),
        expiredLots: toSafeNumber(rows[0].expired_lots, 'expired_lots'),
    });
});

router.get('/lots/expiry-alerts', requireRoles('stocker', 'admin'), async (request, response) => {
    const { search, pattern, page, limit, offset } = getSearchPagination(request.query);
    const alertFilter = `
        l.archived_at IS NULL AND p.archived_at IS NULL
        AND l.remaining_qty > 0
        AND l.expiry_date <= DATE_ADD(CURRENT_DATE, INTERVAL 30 DAY)
        AND (? = '' OR p.product_name LIKE ? ESCAPE '!' OR p.barcode LIKE ? ESCAPE '!'
             OR l.lot_code LIKE ? ESCAPE '!')
    `;
    const pool = getPool();
    const [[countRows], [rows]] = await Promise.all([
        pool.execute(`
            SELECT COUNT(*) AS total
            FROM stock_lots AS l
            INNER JOIN products AS p ON p.product_id = l.product_id
            WHERE ${alertFilter}
        `, [search, pattern, pattern, pattern]),
        pool.execute(`
            SELECT l.lot_id, l.lot_code, p.barcode, p.product_name, l.receive_date, l.expiry_date,
                   l.boxes, l.items_per_box, l.received_qty, l.remaining_qty,
                   l.shelf_qty, l.backroom_qty, l.quarantine_qty, l.archived_at
            FROM stock_lots AS l
            INNER JOIN products AS p ON p.product_id = l.product_id
            WHERE ${alertFilter}
            ORDER BY (l.expiry_date < CURRENT_DATE) DESC, l.expiry_date ASC,
                     p.barcode ASC, l.lot_id ASC
            LIMIT ? OFFSET ?
        `, [search, pattern, pattern, pattern, limit, offset]),
    ]);

    const total = toSafeNumber(countRows[0].total, 'total');
    response.json({
        items: rows.map(toLotDto),
        pagination: toPagination(page, limit, total),
    });
});

router.get('/lots', requireRoles('stocker', 'admin'), async (request, response) => {
    const { page, limit, offset } = getPagination(request.query);
    const expiredOnly = getOptionalBoolean(request.query, 'expiredOnly');
    const archivedOnly = getOptionalBoolean(request.query, 'archivedOnly');
    if (archivedOnly && request.user.role !== 'admin') {
        throw new ApiError(403, 'เฉพาะ Admin เท่านั้นที่ดู Lot ใน Archive ได้');
    }
    const filters = [
        archivedOnly
            ? '(l.archived_at IS NOT NULL OR p.archived_at IS NOT NULL)'
            : 'l.archived_at IS NULL AND p.archived_at IS NULL',
    ];
    if (expiredOnly) filters.push('l.expiry_date < CURRENT_DATE');
    const filter = filters.length > 0 ? `WHERE ${filters.join(' AND ')}` : '';
    const pool = getPool();
    const [[countRows], [rows]] = await Promise.all([
        pool.execute(`
            SELECT COUNT(*) AS total
            FROM stock_lots AS l
            INNER JOIN products AS p ON p.product_id = l.product_id
            ${filter}
        `),
        pool.execute(`
            SELECT l.lot_id, l.lot_code, p.barcode, p.product_name, l.receive_date, l.expiry_date,
                   l.boxes, l.items_per_box, l.received_qty, l.remaining_qty,
                   l.shelf_qty, l.backroom_qty, l.quarantine_qty, l.archived_at
            FROM stock_lots AS l
            INNER JOIN products AS p ON p.product_id = l.product_id
            ${filter}
            ORDER BY l.receive_date DESC, l.lot_id DESC
            LIMIT ? OFFSET ?
        `, [limit, offset]),
    ]);

    const total = toSafeNumber(countRows[0].total, 'total');
    response.json({
        items: rows.map(toLotDto),
        pagination: toPagination(page, limit, total),
    });
});

router.get('/lots/search', requireRoles('stocker', 'admin'), async (request, response) => {
    const { search, pattern, page, limit, offset } = getSearchPagination(request.query);
    const expiredOnly = getOptionalBoolean(request.query, 'expiredOnly');
    const archivedOnly = getOptionalBoolean(request.query, 'archivedOnly');
    if (archivedOnly && request.user.role !== 'admin') {
        throw new ApiError(403, 'เฉพาะ Admin เท่านั้นที่ดู Lot ใน Archive ได้');
    }
    const archiveCondition = archivedOnly
        ? '(l.archived_at IS NOT NULL OR p.archived_at IS NOT NULL)'
        : '(l.archived_at IS NULL AND p.archived_at IS NULL)';
    const searchCondition = `
        (? = '' OR p.product_name LIKE ? ESCAPE '!' OR p.barcode LIKE ? ESCAPE '!'
         OR l.lot_code LIKE ? ESCAPE '!')
        AND (? = FALSE OR l.expiry_date < CURRENT_DATE)
        AND ${archiveCondition}
    `;
    const pool = getPool();
    const [[countRows], [rows]] = await Promise.all([
        pool.execute(`
            SELECT COUNT(*) AS total
            FROM stock_lots AS l
            INNER JOIN products AS p ON p.product_id = l.product_id
            WHERE ${searchCondition}
        `, [search, pattern, pattern, pattern, expiredOnly]),
        pool.execute(`
            SELECT l.lot_id, l.lot_code, p.barcode, p.product_name, l.receive_date, l.expiry_date,
                   l.boxes, l.items_per_box, l.received_qty, l.remaining_qty,
                   l.shelf_qty, l.backroom_qty, l.quarantine_qty, l.archived_at
            FROM stock_lots AS l
            INNER JOIN products AS p ON p.product_id = l.product_id
            WHERE ${searchCondition}
            ORDER BY l.receive_date DESC, l.lot_id DESC
            LIMIT ? OFFSET ?
        `, [search, pattern, pattern, pattern, expiredOnly, limit, offset]),
    ]);

    const total = toSafeNumber(countRows[0].total, 'total');
    response.json({
        items: rows.map(toLotDto),
        pagination: toPagination(page, limit, total),
    });
});

router.get('/lots/code/:lotCode', requireRoles('stocker', 'admin'), async (request, response) => {
    const lotCode = requireText(request.params.lotCode, 'Lot Code', 100);
    const [rows] = await getPool().execute(`
        SELECT l.lot_id, l.lot_code, p.barcode, p.product_name, l.receive_date, l.expiry_date,
               l.boxes, l.items_per_box, l.received_qty, l.remaining_qty,
               l.shelf_qty, l.backroom_qty, l.quarantine_qty, l.archived_at
        FROM stock_lots AS l
        INNER JOIN products AS p ON p.product_id = l.product_id
        WHERE l.lot_code = ?
        LIMIT 1
    `, [lotCode]);
    response.json(rows.length === 0 ? null : toLotDto(rows[0]));
});

router.get('/lots/:lotId/label', requireRoles('stocker', 'admin'), async (request, response) => {
    const lotId = requirePositiveInteger(request.params.lotId, 'Lot ID');
    const [rows] = await getPool().execute(
        'SELECT lot_code FROM stock_lots WHERE lot_id = ?',
        [lotId],
    );
    if (rows.length === 0) {
        throw new ApiError(404, 'ไม่พบ Lot ที่ต้องการพิมพ์ฉลาก');
    }

    const svg = bwipjs.toSVG({
        bcid: 'code128',
        text: rows[0].lot_code,
        scale: 3,
        height: 12,
        includetext: true,
        textxalign: 'center',
    });
    response.type('image/svg+xml').send(svg);
});

router.post('/lots/:lotId/transfer', requireRoles('stocker', 'admin'), async (request, response) => {
    const lotId = requirePositiveInteger(request.params.lotId, 'Lot ID');
    const fromLocation = requireStockLocation(request.body?.fromLocation, 'ตำแหน่งต้นทาง');
    const toLocation = requireStockLocation(request.body?.toLocation, 'ตำแหน่งปลายทาง');
    const quantity = requirePositiveInteger(request.body?.quantity, 'จำนวนที่โอน');
    if (fromLocation === toLocation) {
        throw new ApiError(400, 'ตำแหน่งต้นทางและปลายทางต้องไม่ซ้ำกัน');
    }

    const balances = await withTransaction(async (connection) => {
        const [lots] = await connection.execute(`
            SELECT lot_code, expiry_date, expiry_date < CURRENT_DATE AS is_expired,
                   archived_at, shelf_qty, backroom_qty, quarantine_qty
            FROM stock_lots
            WHERE lot_id = ?
            FOR UPDATE
        `, [lotId]);
        if (lots.length === 0) throw new ApiError(404, 'ไม่พบ Lot ที่ต้องการโอน');
        const lot = lots[0];
        if (lot.archived_at !== null) throw new ApiError(409, 'ไม่สามารถโอน Lot ใน Archive ได้');

        const fromColumn = LOCATION_COLUMNS[fromLocation];
        const toColumn = LOCATION_COLUMNS[toLocation];
        const fromQty = toSafeNumber(lot[fromColumn], fromColumn);
        const toQty = toSafeNumber(lot[toColumn], toColumn);
        if (fromQty < quantity) {
            throw new ApiError(409, `จำนวนในตำแหน่ง ${fromLocation} ไม่เพียงพอ (คงเหลือ ${fromQty} ชิ้น)`);
        }
        if (toLocation === 'SHELF' && lot.is_expired) {
            throw new ApiError(409, 'ไม่สามารถโอน Lot ที่หมดอายุแล้วขึ้นชั้นขายได้');
        }

        await connection.execute(`
            UPDATE stock_lots
            SET ${fromColumn} = ?, ${toColumn} = ?
            WHERE lot_id = ?
        `, [fromQty - quantity, toQty + quantity, lotId]);
        await connection.execute(`
            INSERT INTO stock_movements
                (lot_id, movement_type, quantity_change, from_location, to_location, note, created_by_user_id)
            VALUES (?, 'TRANSFER', ?, ?, ?, 'โอนย้ายระหว่างตำแหน่ง', ?)
        `, [lotId, quantity, fromLocation, toLocation, request.user.id]);
        return {
            lotCode: lot.lot_code,
            fromLocation,
            fromQty: fromQty - quantity,
            toLocation,
            toQty: toQty + quantity,
        };
    });

    response.json({ message: 'โอนย้ายสต็อกเรียบร้อยแล้ว', ...balances });
});

router.get('/products/lookup/:barcode', requireRoles('stocker', 'admin'), async (request, response) => {
    const barcode = requireText(request.params.barcode, 'Barcode', 64);
    const [rows] = await getPool().execute(`
        SELECT barcode, product_name, items_per_box
        FROM products
        WHERE barcode = ? AND is_active = TRUE AND archived_at IS NULL
        LIMIT 1
    `, [barcode]);

    if (rows.length === 0) {
        response.json(null);
        return;
    }

    response.json({
        barcode: rows[0].barcode,
        name: rows[0].product_name,
        itemsPerBox: toSafeNumber(rows[0].items_per_box, 'items_per_box'),
    });
});

router.get('/products/search', requireRoles('stocker', 'admin'), async (request, response) => {
    const { search, pattern, page, limit, offset } = getSearchPagination(request.query);
    if (!search) {
        throw new ApiError(400, 'กรุณาระบุคำค้นหาชื่อสินค้าหรือ Barcode');
    }

    const pool = getPool();
    const searchCondition = `
        is_active = TRUE
        AND archived_at IS NULL
        AND (product_name LIKE ? ESCAPE '!' OR barcode LIKE ? ESCAPE '!')
    `;
    const [[countRows], [rows]] = await Promise.all([
        pool.execute(`
            SELECT COUNT(*) AS total
            FROM products
            WHERE ${searchCondition}
        `, [pattern, pattern]),
        pool.execute(`
            SELECT barcode, product_name, items_per_box
            FROM products
            WHERE ${searchCondition}
            ORDER BY product_name, barcode
            LIMIT ? OFFSET ?
        `, [pattern, pattern, limit, offset]),
    ]);

    const total = toSafeNumber(countRows[0].total, 'total');
    response.json({
        items: rows.map((row) => ({
            barcode: row.barcode,
            name: row.product_name,
            itemsPerBox: toSafeNumber(row.items_per_box, 'items_per_box'),
        })),
        pagination: toPagination(page, limit, total),
    });
});

router.post('/lots', requireRoles('stocker', 'admin'), async (request, response) => {
    const body = request.body || {};
    const barcode = requireText(body.barcode, 'Barcode', 64);
    const name = requireText(body.name, 'ชื่อสินค้า', 255);
    const receiveDate = requireDate(body.receiveDate, 'วันที่รับเข้า');
    const expiryDate = requireDate(body.expiryDate, 'วันหมดอายุ');
    const boxes = requirePositiveInteger(body.boxes, 'จำนวนลัง');
    const itemsPerBox = requirePositiveInteger(body.itemsPerBox, 'จำนวนชิ้นต่อลัง');
    const totalQty = boxes * itemsPerBox;

    if (boxes > 4294967295 || itemsPerBox > 4294967295 || !Number.isSafeInteger(totalQty)) {
        throw new ApiError(400, 'จำนวนสินค้ามากเกินกว่าที่ระบบรองรับ');
    }

    const lotCode = `LOT${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
    const lotId = await withTransaction(async (connection) => {
        const [products] = await connection.execute(
            'SELECT product_id, product_name, archived_at FROM products WHERE barcode = ? FOR UPDATE',
            [barcode],
        );

        let productId;
        if (products.length > 0) {
            if (products[0].archived_at !== null) {
                throw new ApiError(409, 'สินค้านี้อยู่ใน Archive กรุณากู้คืนสินค้าก่อนรับ Lot ใหม่');
            }
            if (products[0].product_name !== name) {
                throw new ApiError(409, 'ชื่อสินค้าไม่ตรงกับข้อมูลในฐานข้อมูลสำหรับ Barcode นี้');
            }

            productId = products[0].product_id;
            await connection.execute(`
                UPDATE products
                SET items_per_box = ?, is_active = TRUE, stock_qty = stock_qty + ?
                WHERE product_id = ?
            `, [itemsPerBox, totalQty, productId]);
        } else {
            const [productResult] = await connection.execute(`
                INSERT INTO products (barcode, product_name, items_per_box, stock_qty)
                VALUES (?, ?, ?, ?)
            `, [barcode, name, itemsPerBox, totalQty]);
            productId = productResult.insertId;
        }

        const [lotResult] = await connection.execute(`
            INSERT INTO stock_lots
                (product_id, lot_code, receive_date, expiry_date, boxes, items_per_box,
                 remaining_qty, backroom_qty)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `, [productId, lotCode, receiveDate, expiryDate, boxes, itemsPerBox, totalQty, totalQty]);

        await connection.execute(`
            INSERT INTO stock_movements
                (lot_id, movement_type, quantity_change, location, note, created_by_user_id)
            VALUES (?, 'RECEIVE', ?, 'BACKROOM', 'รับสินค้าเข้าหลังร้าน', ?)
        `, [lotResult.insertId, totalQty, request.user.id]);

        return lotResult.insertId;
    });

    response.status(201).json({
        id: toSafeNumber(lotId, 'lot_id'),
        lotCode,
        message: 'บันทึกรับสินค้าเข้าหลังร้านเรียบร้อยแล้ว',
    });
});

router.put('/lots/:lotId', requireRoles('stocker', 'admin'), async (request, response) => {
    const lotId = requirePositiveInteger(request.params.lotId, 'Lot ID');
    const body = request.body || {};
    const location = requireStockLocation(body.location);
    const quantity = requireNonNegativeInteger(body.quantity, 'จำนวนคงเหลือ');
    const locationColumn = LOCATION_COLUMNS[location];

    await withTransaction(async (connection) => {
        const [lots] = await connection.execute(`
            SELECT product_id, expiry_date, expiry_date < CURRENT_DATE AS is_expired,
                   received_qty, remaining_qty,
                   shelf_qty, backroom_qty, quarantine_qty, archived_at
            FROM stock_lots
            WHERE lot_id = ?
            FOR UPDATE
        `, [lotId]);
        if (lots.length === 0) {
            throw new ApiError(404, 'ไม่พบ Lot ที่ต้องการแก้ไข');
        }
        if (lots[0].archived_at !== null) {
            throw new ApiError(409, 'Lot อยู่ใน Archive กรุณากู้คืนก่อนแก้ไข');
        }

        const previousLocationQty = toSafeNumber(lots[0][locationColumn], locationColumn);
        if (location === 'SHELF' && lots[0].is_expired
            && quantity > previousLocationQty) {
            throw new ApiError(409, 'ไม่สามารถเพิ่มสินค้าที่หมดอายุแล้วกลับขึ้นชั้นขายได้');
        }

        const receivedQty = toSafeNumber(lots[0].received_qty, 'received_qty');
        const previousQty = toSafeNumber(lots[0].remaining_qty, 'remaining_qty');
        const nextQty = previousQty + quantity - previousLocationQty;
        if (!Number.isSafeInteger(nextQty) || nextQty < 0 || nextQty > receivedQty) {
            throw new ApiError(400, 'จำนวนคงเหลือต้องไม่มากกว่าจำนวนที่รับเข้า');
        }

        if (quantity !== previousLocationQty) {
            await connection.execute(`
                UPDATE stock_lots
                SET ${locationColumn} = ?, remaining_qty = ?
                WHERE lot_id = ?
            `, [quantity, nextQty, lotId]);
            const stockDelta = quantity - previousLocationQty;
            const [productUpdateResult] = await connection.execute(`
                UPDATE products
                SET stock_qty = stock_qty + ?
                WHERE product_id = ? AND stock_qty >= ?
            `, [stockDelta, lots[0].product_id, Math.max(0, -stockDelta)]);
            if (productUpdateResult.affectedRows !== 1) {
                throw new ApiError(409, 'ยอดรวมสินค้าไม่เพียงพอสำหรับปรับตำแหน่งนี้');
            }
            await connection.execute(`
                INSERT INTO stock_movements
                    (lot_id, movement_type, quantity_change, location, note, created_by_user_id)
                VALUES (?, 'ADJUSTMENT', ?, ?, 'ปรับยอดตามการตรวจนับ', ?)
            `, [lotId, quantity - previousLocationQty, location, request.user.id]);
        }
    });

    response.json({ message: 'อัปเดตยอดตำแหน่งสต็อกเรียบร้อยแล้ว', location, quantity });
});

router.get('/products', requireRoles('stocker', 'admin'), async (request, response) => {
    const { search, pattern, page, limit, offset } = getSearchPagination(request.query);
    const archivedOnly = getOptionalBoolean(request.query, 'archivedOnly');
    const archiveCondition = archivedOnly
        ? 'p.archived_at IS NOT NULL'
        : 'p.archived_at IS NULL';
    const searchCondition = `
        (? = '' OR p.product_name LIKE ? ESCAPE '!' OR p.barcode LIKE ? ESCAPE '!')
        AND ${archiveCondition}
    `;
    const pool = getPool();
    const [[countRows], [rows]] = await Promise.all([
        pool.execute(`
            SELECT COUNT(*) AS total
            FROM products AS p
            WHERE ${searchCondition}
        `, [search, pattern, pattern]),
        pool.execute(`
            SELECT p.product_id, p.barcode, p.product_name, p.items_per_box, p.stock_qty, p.is_active, p.archived_at
            FROM products AS p
            WHERE ${searchCondition}
            ORDER BY p.product_name, p.barcode
            LIMIT ? OFFSET ?
        `, [search, pattern, pattern, limit, offset]),
    ]);

    const total = toSafeNumber(countRows[0].total, 'total');
    response.json({
        items: rows.map((row) => ({
            id: toSafeNumber(row.product_id, 'product_id'),
            barcode: row.barcode,
            name: row.product_name,
            itemsPerBox: toSafeNumber(row.items_per_box, 'items_per_box'),
            stockQty: toSafeNumber(row.stock_qty, 'stock_qty'),
            isActive: Boolean(row.is_active),
            isArchived: row.archived_at !== null,
        })),
        pagination: toPagination(page, limit, total),
    });
});

router.post('/products', requireRoles('stocker', 'admin'), async (request, response) => {
    const body = request.body || {};
    const barcode = requireText(body.barcode, 'Barcode', 64);
    const name = requireText(body.name, 'ชื่อสินค้า', 255);
    const itemsPerBox = body.itemsPerBox === undefined
        ? 1
        : requirePositiveInteger(body.itemsPerBox, 'จำนวนชิ้นต่อลัง');
    if (itemsPerBox > 4294967295) {
        throw new ApiError(400, 'จำนวนชิ้นต่อลังมากเกินกว่าที่ระบบรองรับ');
    }

    const [result] = await getPool().execute(`
        INSERT INTO products (barcode, product_name, items_per_box)
        VALUES (?, ?, ?)
    `, [barcode, name, itemsPerBox]);

    response.status(201).json({
        id: toSafeNumber(result.insertId, 'product_id'),
        message: 'เพิ่มสินค้าเรียบร้อยแล้ว',
    });
});

router.put('/products/:productId', requireRoles('stocker', 'admin'), async (request, response) => {
    const productId = requirePositiveInteger(request.params.productId, 'Product ID');
    const name = requireText(request.body?.name, 'ชื่อสินค้า', 255);

    await withTransaction(async (connection) => {
        const [products] = await connection.execute(
            'SELECT product_id, stock_qty, archived_at FROM products WHERE product_id = ? FOR UPDATE',
            [productId],
        );
        if (products.length === 0) {
            throw new ApiError(404, 'ไม่พบสินค้าที่ต้องการแก้ไข');
        }
        if (products[0].archived_at !== null) {
            throw new ApiError(409, 'สินค้าอยู่ใน Archive กรุณากู้คืนก่อนแก้ไข');
        }

        await connection.execute(
            'UPDATE products SET product_name = ? WHERE product_id = ?',
            [name, productId],
        );
    });

    response.json({ message: 'แก้ไขชื่อสินค้าเรียบร้อยแล้ว' });
});

router.delete('/products/:productId', requireRoles('stocker', 'admin'), async (request, response) => {
    const productId = requirePositiveInteger(request.params.productId, 'Product ID');

    await withTransaction(async (connection) => {
        const [products] = await connection.execute(
            'SELECT product_id, stock_qty, archived_at FROM products WHERE product_id = ? FOR UPDATE',
            [productId],
        );
        if (products.length === 0) {
            throw new ApiError(404, 'ไม่พบสินค้าที่ต้องการลบ');
        }
        if (products[0].archived_at !== null) {
            throw new ApiError(409, 'สินค้าอยู่ใน Archive อยู่แล้ว');
        }
        if (toSafeNumber(products[0].stock_qty, 'stock_qty') > 0) {
            throw new ApiError(409, 'ไม่สามารถเก็บสินค้าที่มียอดคงเหลือใน Archive ได้ กรุณาจัดการสต็อกก่อน');
        }

        await connection.execute(`
            UPDATE products
            SET archived_at = CURRENT_TIMESTAMP
            WHERE product_id = ?
        `, [productId]);
        await connection.execute(`
            UPDATE stock_lots
            SET archived_at = CURRENT_TIMESTAMP, archived_by_product = TRUE
            WHERE product_id = ?
              AND archived_at IS NULL
        `, [productId]);
    });

    response.json({ message: 'เก็บสินค้าและ Lot ที่เกี่ยวข้องไว้ใน Archive แล้ว โดยยังรักษาประวัติการขาย' });
});

router.post('/products/:productId/restore', requireRoles('stocker', 'admin'), async (request, response) => {
    const productId = requirePositiveInteger(request.params.productId, 'Product ID');

    await withTransaction(async (connection) => {
        const [products] = await connection.execute(
            'SELECT product_id, archived_at FROM products WHERE product_id = ? FOR UPDATE',
            [productId],
        );
        if (products.length === 0) {
            throw new ApiError(404, 'ไม่พบสินค้าที่ต้องการกู้คืน');
        }
        if (products[0].archived_at === null) {
            throw new ApiError(409, 'สินค้านี้ไม่ได้อยู่ใน Archive');
        }

        await connection.execute(`
            UPDATE products
            SET archived_at = NULL
            WHERE product_id = ?
        `, [productId]);
        await connection.execute(`
            UPDATE stock_lots
            SET archived_at = NULL, archived_by_product = FALSE
            WHERE product_id = ? AND archived_by_product = TRUE
        `, [productId]);
    });

    response.json({ message: 'กู้คืนสินค้าและ Lot ที่เกี่ยวข้องแล้ว' });
});

router.delete('/lots/:lotId', requireRoles('stocker', 'admin'), async (request, response) => {
    const lotId = requirePositiveInteger(request.params.lotId, 'Lot ID');

    await withTransaction(async (connection) => {
        const [lots] = await connection.execute(
            'SELECT lot_id, remaining_qty, archived_at FROM stock_lots WHERE lot_id = ? FOR UPDATE',
            [lotId],
        );
        if (lots.length === 0) {
            throw new ApiError(404, 'ไม่พบ Lot ที่ต้องการลบ');
        }
        if (lots[0].archived_at !== null) {
            throw new ApiError(409, 'Lot อยู่ใน Archive อยู่แล้ว');
        }
        if (toSafeNumber(lots[0].remaining_qty, 'remaining_qty') > 0) {
            throw new ApiError(409, 'ไม่สามารถเก็บ Lot ที่ยังมียอดคงเหลือใน Archive ได้ กรุณาย้ายหรือปรับยอดก่อน');
        }

        const [sales] = await connection.execute(`
            SELECT COUNT(*) AS sale_count
            FROM stock_movements
            WHERE lot_id = ? AND movement_type = 'SALE'
        `, [lotId]);
        if (toSafeNumber(sales[0].sale_count, 'sale_count') > 0 && request.user.role !== 'admin') {
            throw new ApiError(409, 'Lot นี้มีประวัติการขายแล้ว จึงไม่สามารถลบได้');
        }

        await connection.execute(
            'UPDATE stock_lots SET archived_at = CURRENT_TIMESTAMP, archived_by_product = FALSE WHERE lot_id = ?',
            [lotId],
        );
    });

    response.json({ message: 'เก็บ Lot ไว้ใน Archive แล้ว โดยยังรักษาประวัติ Stock Movement' });
});

router.post('/lots/:lotId/restore', requireRoles('admin'), async (request, response) => {
    const lotId = requirePositiveInteger(request.params.lotId, 'Lot ID');

    await withTransaction(async (connection) => {
        const [lots] = await connection.execute(`
            SELECT l.archived_at, p.archived_at AS product_archived_at
            FROM stock_lots AS l
            INNER JOIN products AS p ON p.product_id = l.product_id
            WHERE l.lot_id = ?
            FOR UPDATE
        `, [lotId]);
        if (lots.length === 0) {
            throw new ApiError(404, 'ไม่พบ Lot ที่ต้องการกู้คืน');
        }
        if (lots[0].product_archived_at !== null) {
            throw new ApiError(409, 'กรุณากู้คืนสินค้าก่อนกู้คืน Lot');
        }
        if (lots[0].archived_at === null) {
            throw new ApiError(409, 'Lot นี้ไม่ได้อยู่ใน Archive');
        }

        await connection.execute(
            'UPDATE stock_lots SET archived_at = NULL, archived_by_product = FALSE WHERE lot_id = ?',
            [lotId],
        );
    });

    response.json({ message: 'กู้คืน Lot เรียบร้อยแล้ว' });
});

router.get('/sellable-lots/lookup/:lotCode', requireRoles('cashier', 'admin'), async (request, response) => {
    const lotCode = requireText(request.params.lotCode, 'Lot Code', 100);
    const [rows] = await getPool().execute(`
        SELECT l.lot_id, l.lot_code, p.barcode, p.product_name, l.receive_date, l.expiry_date,
               l.boxes, l.items_per_box, l.received_qty, l.remaining_qty,
               l.shelf_qty, l.backroom_qty, l.quarantine_qty, l.archived_at
        FROM stock_lots AS l
        INNER JOIN products AS p ON p.product_id = l.product_id
        WHERE l.lot_code = ? AND l.shelf_qty > 0
          AND l.expiry_date >= CURRENT_DATE
          AND l.archived_at IS NULL AND p.archived_at IS NULL AND p.is_active = TRUE
        LIMIT 1
    `, [lotCode]);
    response.json(rows.length === 0 ? null : toLotDto(rows[0]));
});

router.get('/sellable-lots', requireRoles('cashier', 'admin'), async (request, response) => {
    const { search, pattern, page, limit, offset } = getSearchPagination(request.query);
    const filter = `
        l.shelf_qty > 0 AND l.expiry_date >= CURRENT_DATE
        AND l.archived_at IS NULL AND p.archived_at IS NULL AND p.is_active = TRUE
        AND (? = '' OR l.lot_code LIKE ? ESCAPE '!' OR p.barcode LIKE ? ESCAPE '!'
             OR p.product_name LIKE ? ESCAPE '!')
    `;
    const pool = getPool();
    const [[countRows], [rows]] = await Promise.all([
        pool.execute(`
            SELECT COUNT(*) AS total
            FROM stock_lots AS l
            INNER JOIN products AS p ON p.product_id = l.product_id
            WHERE ${filter}
        `, [search, pattern, pattern, pattern]),
        pool.execute(`
            SELECT l.lot_id, l.lot_code, p.barcode, p.product_name, l.receive_date, l.expiry_date,
                   l.boxes, l.items_per_box, l.received_qty, l.remaining_qty,
                   l.shelf_qty, l.backroom_qty, l.quarantine_qty, l.archived_at
            FROM stock_lots AS l
            INNER JOIN products AS p ON p.product_id = l.product_id
            WHERE ${filter}
            ORDER BY l.expiry_date, l.lot_code
            LIMIT ? OFFSET ?
        `, [search, pattern, pattern, pattern, limit, offset]),
    ]);
    const total = toSafeNumber(countRows[0].total, 'total');
    response.json({
        items: rows.map((row) => ({ ...toLotDto(row), availableQty: toSafeNumber(row.shelf_qty, 'shelf_qty') })),
        pagination: toPagination(page, limit, total),
    });
});

router.get('/sellable-products', requireRoles('cashier', 'stocker', 'admin'), async (request, response) => {
    const { page, limit, offset } = getPagination(request.query);
    const pool = getPool();
    const sellableCondition = `
        p.is_active = TRUE
        AND p.archived_at IS NULL
        AND p.stock_qty > 0
    `;
    const [[countRows], [rows]] = await Promise.all([
        pool.execute(`
            SELECT COUNT(*) AS total
            FROM products AS p
            WHERE ${sellableCondition}
        `),
        pool.execute(`
            SELECT p.barcode, p.product_name, p.stock_qty AS available_qty,
                   (
                       SELECT MIN(l.expiry_date)
                       FROM stock_lots AS l
                       WHERE l.product_id = p.product_id AND l.remaining_qty > 0
                   ) AS nearest_expiry
            FROM products AS p
            WHERE ${sellableCondition}
            ORDER BY p.product_name, p.barcode
            LIMIT ? OFFSET ?
        `, [limit, offset]),
    ]);

    const total = toSafeNumber(countRows[0].total, 'total');
    response.json({
        items: rows.map((row) => ({
            barcode: row.barcode,
            name: row.product_name,
            availableQty: toSafeNumber(row.available_qty, 'available_qty'),
            nearestExpiry: row.nearest_expiry,
        })),
        pagination: toPagination(page, limit, total),
    });
});

router.get('/sellable-products/search', requireRoles('cashier', 'stocker', 'admin'), async (request, response) => {
    const { search, pattern, page, limit, offset } = getSearchPagination(request.query);
    const searchCondition = `
        (? = '' OR p.product_name LIKE ? ESCAPE '!' OR p.barcode LIKE ? ESCAPE '!')
    `;
    const sellableCondition = `
        p.is_active = TRUE
        AND p.archived_at IS NULL
        AND p.stock_qty > 0
        AND ${searchCondition}
    `;
    const pool = getPool();
    const [[countRows], [rows]] = await Promise.all([
        pool.execute(`
            SELECT COUNT(*) AS total
            FROM products AS p
            WHERE ${sellableCondition}
        `, [search, pattern, pattern]),
        pool.execute(`
            SELECT p.barcode, p.product_name, p.stock_qty AS available_qty,
                   (
                       SELECT MIN(l.expiry_date)
                       FROM stock_lots AS l
                       WHERE l.product_id = p.product_id AND l.remaining_qty > 0
                   ) AS nearest_expiry
            FROM products AS p
            WHERE ${sellableCondition}
            ORDER BY p.product_name, p.barcode
            LIMIT ? OFFSET ?
        `, [search, pattern, pattern, limit, offset]),
    ]);

    const total = toSafeNumber(countRows[0].total, 'total');
    response.json({
        items: rows.map((row) => ({
            barcode: row.barcode,
            name: row.product_name,
            availableQty: toSafeNumber(row.available_qty, 'available_qty'),
            nearestExpiry: row.nearest_expiry,
        })),
        pagination: toPagination(page, limit, total),
    });
});

router.get('/sales', requireRoles('cashier', 'admin'), async (request, response) => {
    const { search, pattern, page, limit, offset } = getSearchPagination(request.query);
    const searchCondition = `
        (? = '' OR so.external_order_id LIKE ? ESCAPE '!'
         OR so.source LIKE ? ESCAPE '!'
         OR EXISTS (
             SELECT 1
             FROM sales_order_items AS search_item
             WHERE search_item.sales_order_id = so.sales_order_id
               AND (search_item.barcode_snapshot LIKE ? ESCAPE '!'
                    OR search_item.product_name_snapshot LIKE ? ESCAPE '!')
         ))
    `;
    const pool = getPool();
    const [[countRows], [rows]] = await Promise.all([
        pool.execute(`
            SELECT COUNT(*) AS total
            FROM sales_orders AS so
            WHERE ${searchCondition}
        `, [search, pattern, pattern, pattern, pattern]),
        pool.execute(`
            SELECT so.sales_order_id, so.external_order_id AS order_id, so.source, so.status,
                   DATE_FORMAT(so.created_at, '%Y-%m-%d %H:%i:%s') AS timestamp,
                   soi.sales_order_item_id, soi.barcode_snapshot AS barcode,
                   soi.product_name_snapshot AS product_name, soi.lot_code_snapshot,
                   soi.quantity
            FROM (
                SELECT so.sales_order_id, so.external_order_id, so.source, so.status, so.created_at
                FROM sales_orders AS so
                WHERE ${searchCondition}
                ORDER BY so.created_at DESC, so.sales_order_id DESC
                LIMIT ? OFFSET ?
            ) AS so
            LEFT JOIN sales_order_items AS soi ON soi.sales_order_id = so.sales_order_id
            ORDER BY so.created_at DESC, soi.sales_order_item_id
        `, [search, pattern, pattern, pattern, pattern, limit, offset]),
    ]);

    const orders = new Map();
    for (const row of rows) {
        if (!orders.has(row.sales_order_id)) {
            orders.set(row.sales_order_id, {
                id: toSafeNumber(row.sales_order_id, 'sales_order_id'),
                order_id: row.order_id,
                source: row.source,
                status: row.status,
                timestamp: row.timestamp,
                details: [],
            });
        }
        if (row.sales_order_item_id !== null) {
            orders.get(row.sales_order_id).details.push({
                barcode: row.barcode,
                product_name: row.product_name,
                lot_code: row.lot_code_snapshot,
                quantity: toSafeNumber(row.quantity, 'quantity'),
            });
        }
    }

    const total = toSafeNumber(countRows[0].total, 'total');
    response.json({
        items: Array.from(orders.values()),
        pagination: toPagination(page, limit, total),
    });
});

router.get('/stock-movements', requireRoles('stocker', 'admin'), async (request, response) => {
    const { search, pattern, page, limit, offset } = getSearchPagination(request.query);
    const movementSource = `
        FROM stock_movements AS sm
        LEFT JOIN stock_lots AS l ON l.lot_id = sm.lot_id
        LEFT JOIN products AS lot_product ON lot_product.product_id = l.product_id
        LEFT JOIN sales_order_items AS soi ON soi.sales_order_item_id = sm.sales_order_item_id
        LEFT JOIN sales_orders AS so ON so.sales_order_id = soi.sales_order_id
        LEFT JOIN users AS created_user ON created_user.user_id = sm.created_by_user_id
        LEFT JOIN users AS updated_user ON updated_user.user_id = sm.updated_by_user_id
    `;
    const searchCondition = `
        (? = '' OR COALESCE(soi.barcode_snapshot, lot_product.barcode, '') LIKE ? ESCAPE '!'
         OR COALESCE(soi.product_name_snapshot, lot_product.product_name, '') LIKE ? ESCAPE '!'
         OR COALESCE(l.lot_code, '') LIKE ? ESCAPE '!'
         OR COALESCE(so.external_order_id, '') LIKE ? ESCAPE '!'
         OR COALESCE(sm.note, '') LIKE ? ESCAPE '!')
    `;
    const pool = getPool();
    const [[countRows], [rows]] = await Promise.all([
        pool.execute(`
            SELECT COUNT(*) AS total
            ${movementSource}
            WHERE ${searchCondition}
        `, [search, pattern, pattern, pattern, pattern, pattern]),
        pool.execute(`
            SELECT sm.stock_movement_id, sm.lot_id, sm.sales_order_item_id,
                   sm.movement_type, sm.quantity_change, sm.location, sm.from_location, sm.to_location, sm.note,
                   DATE_FORMAT(sm.created_at, '%Y-%m-%d %H:%i:%s') AS timestamp,
                   COALESCE(soi.barcode_snapshot, lot_product.barcode) AS barcode,
                   COALESCE(soi.product_name_snapshot, lot_product.product_name) AS product_name,
                   l.lot_code, l.expiry_date, l.archived_at AS lot_archived_at,
                   so.external_order_id AS order_id, so.status AS order_status,
                   created_user.display_name AS created_by,
                   updated_user.display_name AS updated_by
            ${movementSource}
            WHERE ${searchCondition}
            ORDER BY sm.created_at DESC, sm.stock_movement_id DESC
            LIMIT ? OFFSET ?
        `, [search, pattern, pattern, pattern, pattern, pattern, limit, offset]),
    ]);

    const total = toSafeNumber(countRows[0].total, 'total');
    response.json({
        items: rows.map((row) => ({
            id: toSafeNumber(row.stock_movement_id, 'stock_movement_id'),
            lotId: row.lot_id === null ? null : toSafeNumber(row.lot_id, 'lot_id'),
            salesOrderItemId: row.sales_order_item_id === null
                ? null
                : toSafeNumber(row.sales_order_item_id, 'sales_order_item_id'),
            type: row.movement_type,
            quantityChange: toSafeNumber(row.quantity_change, 'quantity_change'),
            location: row.location,
            fromLocation: row.from_location,
            toLocation: row.to_location,
            lotCode: row.lot_code,
            note: row.note,
            timestamp: row.timestamp,
            barcode: row.barcode,
            productName: row.product_name,
            expiryDate: row.expiry_date,
            orderId: row.order_id,
            orderStatus: row.order_status,
            createdBy: row.created_by,
            updatedBy: row.updated_by,
            canEdit: row.movement_type === 'ADJUSTMENT'
                && row.lot_id !== null
                && row.sales_order_item_id === null
                && row.lot_archived_at === null,
        })),
        pagination: toPagination(page, limit, total),
    });
});

router.put('/stock-movements/:movementId', requireRoles('stocker', 'admin'), async (request, response) => {
    const movementId = requirePositiveInteger(request.params.movementId, 'Movement ID');
    const quantityChange = requireNonZeroInteger(request.body?.quantityChange, 'จำนวนเปลี่ยนแปลง');
    const note = requireOptionalText(request.body?.note, 'หมายเหตุ', 255);

    await withTransaction(async (connection) => {
        const [movements] = await connection.execute(`
            SELECT lot_id, sales_order_item_id, movement_type, quantity_change, location
            FROM stock_movements
            WHERE stock_movement_id = ?
            FOR UPDATE
        `, [movementId]);
        if (movements.length === 0) {
            throw new ApiError(404, 'ไม่พบรายการ Stock Movement');
        }

        const movement = movements[0];
        if (movement.movement_type !== 'ADJUSTMENT' || movement.lot_id === null
            || movement.sales_order_item_id !== null) {
            throw new ApiError(409, 'แก้ไขได้เฉพาะรายการ ADJUSTMENT ของ Lot');
        }

        const [lots] = await connection.execute(`
            SELECT product_id, received_qty, remaining_qty, shelf_qty, backroom_qty, quarantine_qty,
                   expiry_date < CURRENT_DATE AS is_expired, archived_at
            FROM stock_lots
            WHERE lot_id = ?
            FOR UPDATE
        `, [movement.lot_id]);
        if (lots.length === 0) {
            throw new ApiError(404, 'ไม่พบ Lot ที่เชื่อมกับรายการนี้');
        }
        if (lots[0].archived_at !== null) {
            throw new ApiError(409, 'Lot อยู่ใน Archive จึงแก้ไข Movement ไม่ได้');
        }

        const previousQuantityChange = toSafeNumber(movement.quantity_change, 'quantity_change');
        const previousQty = toSafeNumber(lots[0].remaining_qty, 'remaining_qty');
        const receivedQty = toSafeNumber(lots[0].received_qty, 'received_qty');
        const location = movement.location || 'BACKROOM';
        const locationColumn = LOCATION_COLUMNS[location];
        const previousLocationQty = toSafeNumber(lots[0][locationColumn], locationColumn);
        const adjustedLocationQty = previousLocationQty + quantityChange - previousQuantityChange;
        const adjustedQty = previousQty + quantityChange - previousQuantityChange;
        if (!Number.isSafeInteger(adjustedQty) || adjustedQty < 0 || adjustedQty > receivedQty) {
            throw new ApiError(409, 'ปรับรายการนี้แล้วจะทำให้ยอดคงเหลือ Lot อยู่นอกช่วงที่รับเข้า');
        }
        if (!Number.isSafeInteger(adjustedLocationQty) || adjustedLocationQty < 0
            || (location === 'SHELF' && lots[0].is_expired
                && adjustedLocationQty > previousLocationQty)) {
            throw new ApiError(409, 'ปรับรายการนี้แล้วตำแหน่งสต็อกจะไม่ถูกต้อง');
        }

        await connection.execute(`
            UPDATE stock_lots SET remaining_qty = ?, ${locationColumn} = ? WHERE lot_id = ?
        `, [adjustedQty, adjustedLocationQty, movement.lot_id]);
        const stockDelta = quantityChange - previousQuantityChange;
        if (stockDelta !== 0) {
            const [productUpdate] = await connection.execute(`
                UPDATE products
                SET stock_qty = stock_qty + ?
                WHERE product_id = ? AND stock_qty >= ?
            `, [stockDelta, lots[0].product_id, Math.max(0, -stockDelta)]);
            if (productUpdate.affectedRows !== 1) {
                throw new ApiError(409, 'ยอดรวมสินค้าไม่เพียงพอสำหรับแก้ไข Movement');
            }
        }
        if (movement.location === null) {
            await connection.execute(
                'UPDATE stock_movements SET location = ? WHERE stock_movement_id = ?',
                [location, movementId],
            );
        }
        if (note === undefined) {
            await connection.execute(
                'UPDATE stock_movements SET quantity_change = ?, updated_by_user_id = ? WHERE stock_movement_id = ?',
                [quantityChange, request.user.id, movementId],
            );
        } else {
            await connection.execute(
                'UPDATE stock_movements SET quantity_change = ?, note = ?, updated_by_user_id = ? WHERE stock_movement_id = ?',
                [quantityChange, note, request.user.id, movementId],
            );
        }
    });

    response.json({ message: 'แก้ไขรายการ Adjustment เรียบร้อยแล้ว' });
});

router.delete('/stock-movements/:movementId', requireRoles('stocker', 'admin'), async (request, response) => {
    const movementId = requirePositiveInteger(request.params.movementId, 'Movement ID');

    await withTransaction(async (connection) => {
        const [movements] = await connection.execute(`
            SELECT lot_id, sales_order_item_id, movement_type, quantity_change, location
            FROM stock_movements
            WHERE stock_movement_id = ?
            FOR UPDATE
        `, [movementId]);
        if (movements.length === 0) {
            throw new ApiError(404, 'ไม่พบรายการ Stock Movement');
        }

        const movement = movements[0];
        if (movement.movement_type !== 'ADJUSTMENT' || movement.lot_id === null
            || movement.sales_order_item_id !== null) {
            throw new ApiError(409, 'ลบได้เฉพาะรายการ ADJUSTMENT ของ Lot');
        }

        const [lots] = await connection.execute(`
            SELECT product_id, received_qty, remaining_qty, shelf_qty, backroom_qty, quarantine_qty, archived_at
            FROM stock_lots
            WHERE lot_id = ?
            FOR UPDATE
        `, [movement.lot_id]);
        if (lots.length === 0) {
            throw new ApiError(404, 'ไม่พบ Lot ที่เชื่อมกับรายการนี้');
        }
        if (lots[0].archived_at !== null) {
            throw new ApiError(409, 'Lot อยู่ใน Archive จึงลบ Movement ไม่ได้');
        }

        const quantityChange = toSafeNumber(movement.quantity_change, 'quantity_change');
        const remainingQty = toSafeNumber(lots[0].remaining_qty, 'remaining_qty') - quantityChange;
        const receivedQty = toSafeNumber(lots[0].received_qty, 'received_qty');
        const location = movement.location || 'BACKROOM';
        const locationColumn = LOCATION_COLUMNS[location];
        const locationQty = toSafeNumber(lots[0][locationColumn], locationColumn) - quantityChange;
        if (!Number.isSafeInteger(remainingQty) || remainingQty < 0 || remainingQty > receivedQty
            || !Number.isSafeInteger(locationQty) || locationQty < 0) {
            throw new ApiError(409, 'ยกเลิกรายการนี้แล้วจะทำให้ยอดคงเหลือ Lot อยู่นอกช่วงที่รับเข้า');
        }

        await connection.execute(`
            UPDATE stock_lots SET remaining_qty = ?, ${locationColumn} = ? WHERE lot_id = ?
        `, [remainingQty, locationQty, movement.lot_id]);
        const [productUpdate] = await connection.execute(
            'UPDATE products SET stock_qty = stock_qty - ? WHERE product_id = ? AND stock_qty >= ?',
            [quantityChange, lots[0].product_id, quantityChange],
        );
        if (productUpdate.affectedRows !== 1) {
            throw new ApiError(409, 'ลบรายการนี้แล้วจะทำให้ยอดสินค้าติดลบ');
        }
        await connection.execute('DELETE FROM stock_movements WHERE stock_movement_id = ?', [movementId]);
    });

    response.json({ message: 'ลบรายการ Adjustment และคืนยอด Lot เรียบร้อยแล้ว' });
});

router.get('/logs', requireRoles('stocker', 'admin'), async (request, response) => {
    const { page, limit, offset } = getPagination(request.query);
    const pool = getPool();
    const [[countRows], [rows]] = await Promise.all([
        pool.execute(`
            SELECT COUNT(*) AS total
            FROM sales_orders
            WHERE status = 'COMPLETED'
        `),
        pool.execute(`
            SELECT so.external_order_id AS order_id, so.source,
                   DATE_FORMAT(so.created_at, '%Y-%m-%d %H:%i:%s') AS timestamp,
                   soi.barcode_snapshot AS barcode,
                   soi.product_name_snapshot AS product_name,
                   soi.quantity AS deducted_qty
            FROM (
                SELECT sales_order_id, external_order_id, source, created_at
                FROM sales_orders
                WHERE status = 'COMPLETED'
                ORDER BY created_at DESC, sales_order_id DESC
                LIMIT ? OFFSET ?
            ) AS so
            INNER JOIN sales_order_items AS soi ON soi.sales_order_id = so.sales_order_id
            ORDER BY so.created_at DESC, soi.sales_order_item_id
        `, [limit, offset]),
    ]);

    const orders = new Map();
    for (const row of rows) {
        if (!orders.has(row.order_id)) {
            orders.set(row.order_id, {
                order_id: row.order_id,
                source: row.source,
                timestamp: row.timestamp,
                details: [],
            });
        }
        orders.get(row.order_id).details.push({
            barcode: row.barcode,
            product_name: row.product_name,
            deducted_qty: toSafeNumber(row.deducted_qty, 'deducted_qty'),
        });
    }

    const total = toSafeNumber(countRows[0].total, 'total');
    response.json({
        items: Array.from(orders.values()),
        pagination: toPagination(page, limit, total),
    });
});

router.post('/sales', requireRoles('cashier', 'admin'), async (request, response) => {
    const body = request.body || {};
    const orderId = requireText(body.order_id, 'Order ID', 100);
    const source = requireText(body.source || 'POS', 'Source', 50);

    if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 100) {
        throw new ApiError(400, 'รายการสินค้าต้องมีตั้งแต่ 1 ถึง 100 รายการ');
    }

    const itemsByLotCode = new Map();
    for (const item of body.items) {
        const lotCode = requireText(item?.lotCode, 'Lot Code', 100);
        const quantity = requirePositiveInteger(item?.qty, 'จำนวนสินค้า');
        const total = (itemsByLotCode.get(lotCode) || 0) + quantity;
        if (!Number.isSafeInteger(total)) {
            throw new ApiError(400, 'จำนวนสินค้าเกินกว่าที่ระบบรองรับ');
        }
        itemsByLotCode.set(lotCode, total);
    }

    const items = Array.from(itemsByLotCode, ([lotCode, quantity]) => ({ lotCode, quantity }))
        .sort((left, right) => left.lotCode.localeCompare(right.lotCode));

    const deductedProducts = await withTransaction(async (connection) => {
        const [orderResult] = await connection.execute(`
            INSERT INTO sales_orders (external_order_id, source, status)
            VALUES (?, ?, 'COMPLETED')
        `, [orderId, source]);
        const salesOrderId = orderResult.insertId;
        const deductions = [];

        for (const item of items) {
            const [lots] = await connection.execute(`
                SELECT l.lot_id, l.product_id, l.lot_code, l.expiry_date,
                       l.expiry_date < CURRENT_DATE AS is_expired,
                       l.remaining_qty, l.shelf_qty, l.archived_at,
                       p.barcode, p.product_name, p.stock_qty, p.is_active, p.archived_at AS product_archived_at
                FROM stock_lots AS l
                INNER JOIN products AS p ON p.product_id = l.product_id
                WHERE l.lot_code = ?
                FOR UPDATE
            `, [item.lotCode]);
            if (lots.length === 0) {
                throw new ApiError(404, `ไม่พบ Lot Code ${item.lotCode}`);
            }

            const product = lots[0];
            if (product.archived_at !== null || product.product_archived_at !== null || !product.is_active) {
                throw new ApiError(409, `Lot ${item.lotCode} ถูกเก็บใน Archive หรือสินค้าไม่พร้อมขาย`);
            }
            if (product.is_expired) {
                throw new ApiError(409, `Lot ${item.lotCode} หมดอายุแล้ว ไม่สามารถขายได้`);
            }
            const availableQty = toSafeNumber(product.stock_qty, 'stock_qty');
            const shelfQty = toSafeNumber(product.shelf_qty, 'shelf_qty');
            if (shelfQty < item.quantity) {
                throw new ApiError(409, `Lot ${item.lotCode} บนชั้นมีไม่พอขาย (คงเหลือ ${shelfQty} ชิ้น)`);
            }

            const [itemResult] = await connection.execute(`
                INSERT INTO sales_order_items
                    (sales_order_id, product_id, barcode_snapshot, product_name_snapshot, lot_code_snapshot, quantity)
                VALUES (?, ?, ?, ?, ?, ?)
            `, [
                salesOrderId,
                product.product_id,
                product.barcode,
                product.product_name,
                product.lot_code,
                item.quantity,
            ]);

            const [lotUpdateResult] = await connection.execute(`
                UPDATE stock_lots
                SET shelf_qty = shelf_qty - ?, remaining_qty = remaining_qty - ?
                WHERE lot_id = ? AND shelf_qty >= ? AND expiry_date >= CURRENT_DATE
            `, [item.quantity, item.quantity, product.lot_id, item.quantity]);
            if (lotUpdateResult.affectedRows !== 1) {
                throw new ApiError(409, `Lot ${item.lotCode} บนชั้นมีสต็อกไม่เพียงพอหรือหมดอายุแล้ว`);
            }

            const [productUpdateResult] = await connection.execute(`
                UPDATE products
                SET stock_qty = stock_qty - ?
                WHERE product_id = ? AND stock_qty >= ?
            `, [item.quantity, product.product_id, item.quantity]);
            if (productUpdateResult.affectedRows !== 1) {
                throw new ApiError(409, `สินค้า ${product.product_name} มีสต็อกไม่เพียงพอ`);
            }

            await connection.execute(`
                INSERT INTO stock_movements
                    (lot_id, sales_order_item_id, movement_type, quantity_change, location, note, created_by_user_id)
                VALUES (?, ?, 'SALE', ?, 'SHELF', 'ขายตามฉลาก Lot', ?)
            `, [product.lot_id, itemResult.insertId, -item.quantity, request.user.id]);

            deductions.push({
                barcode: product.barcode,
                product_name: product.product_name,
                lot_code: product.lot_code,
                deducted_qty: item.quantity,
                remaining_qty: availableQty - item.quantity,
                shelf_qty: shelfQty - item.quantity,
            });
        }

        return deductions;
    });

    response.status(201).json({
        success: true,
        message: 'ตัดสต็อกสำเร็จ',
        order_id: orderId,
        deducted_products: deductedProducts,
    });
});

router.post('/sales/:salesOrderId/cancel', requireRoles('admin'), async (request, response) => {
    const salesOrderId = requirePositiveInteger(request.params.salesOrderId, 'Sales Order ID');

    const restoredItems = await withTransaction(async (connection) => {
        const [orders] = await connection.execute(`
            SELECT sales_order_id, status
            FROM sales_orders
            WHERE sales_order_id = ?
            FOR UPDATE
        `, [salesOrderId]);
        if (orders.length === 0) {
            throw new ApiError(404, 'ไม่พบรายการขายที่ต้องการยกเลิก');
        }
        if (orders[0].status !== 'COMPLETED') {
            throw new ApiError(409, 'รายการขายนี้ถูกยกเลิกไปแล้ว');
        }

        const [items] = await connection.execute(`
            SELECT soi.sales_order_item_id, soi.product_id, soi.quantity,
                   sm.lot_id, sm.quantity_change AS sold_quantity_change,
                   l.expiry_date < CURRENT_DATE AS is_expired,
                   l.archived_at AS lot_archived_at, l.received_qty, l.remaining_qty
            FROM sales_order_items AS soi
            LEFT JOIN stock_movements AS sm
                ON sm.sales_order_item_id = soi.sales_order_item_id
               AND sm.movement_type = 'SALE'
            LEFT JOIN stock_lots AS l ON l.lot_id = sm.lot_id
            WHERE soi.sales_order_id = ?
            ORDER BY soi.sales_order_item_id
            FOR UPDATE
        `, [salesOrderId]);

        const restored = [];
        for (const item of items) {
            if (item.lot_id === null || item.sold_quantity_change === null) {
                throw new ApiError(409, 'รายการขายเดิมไม่มีข้อมูล Lot จึงไม่สามารถคืนสต็อกไปยัง Lot ที่ถูกต้องได้');
            }
            if (item.lot_archived_at !== null) {
                throw new ApiError(409, 'Lot ที่ขายถูกเก็บใน Archive จึงไม่สามารถคืนสต็อกได้');
            }
            const quantity = toSafeNumber(item.quantity, 'quantity');
            if (toSafeNumber(item.sold_quantity_change, 'sold_quantity_change') !== -quantity) {
                throw new ApiError(409, 'จำนวนในประวัติ Lot ไม่ตรงกับรายการขาย จึงยกเลิกไม่ได้');
            }
            const location = item.is_expired
                ? 'QUARANTINE'
                : 'SHELF';
            const locationColumn = LOCATION_COLUMNS[location];
            const nextRemainingQty = toSafeNumber(item.remaining_qty, 'remaining_qty') + quantity;
            if (nextRemainingQty > toSafeNumber(item.received_qty, 'received_qty')) {
                throw new ApiError(409, 'คืนสต็อกแล้วจะทำให้ยอด Lot เกินจำนวนที่รับเข้า');
            }
            const [updateResult] = await connection.execute(`
                UPDATE products
                SET stock_qty = stock_qty + ?
                WHERE product_id = ?
            `, [quantity, item.product_id]);
            if (updateResult.affectedRows !== 1) {
                throw new Error('Product disappeared while cancelling a completed sale');
            }

            await connection.execute(`
                UPDATE stock_lots
                SET ${locationColumn} = ${locationColumn} + ?, remaining_qty = remaining_qty + ?
                WHERE lot_id = ?
            `, [quantity, quantity, item.lot_id]);
            await connection.execute(`
                INSERT INTO stock_movements
                    (lot_id, sales_order_item_id, movement_type, quantity_change, location, note, created_by_user_id)
                VALUES (?, ?, 'ADJUSTMENT', ?, ?, 'คืนสต็อกจากการยกเลิกคำสั่งขาย', ?)
            `, [item.lot_id, item.sales_order_item_id, quantity, location, request.user.id]);
            restored.push({
                salesOrderItemId: toSafeNumber(item.sales_order_item_id, 'sales_order_item_id'),
                quantity,
                location,
            });
        }

        const [updateOrderResult] = await connection.execute(`
            UPDATE sales_orders
            SET status = 'CANCELLED'
            WHERE sales_order_id = ? AND status = 'COMPLETED'
        `, [salesOrderId]);
        if (updateOrderResult.affectedRows !== 1) {
            throw new ApiError(409, 'ไม่สามารถยกเลิกรายการขายนี้ได้');
        }

        return restored;
    });

    response.json({
        message: 'ยกเลิกการขายและคืนสต็อกเรียบร้อยแล้ว',
        restored_items: restoredItems,
    });
});

router.use((request, response) => {
    response.status(404).json({ error: 'ไม่พบ API ที่เรียกใช้งาน' });
});

module.exports = router;
