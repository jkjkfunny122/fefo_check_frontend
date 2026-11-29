USE stocklot_fefo;

START TRANSACTION;

-- Safe to rerun: existing demo products, lots, and receive movements are not duplicated.
INSERT INTO products (barcode, product_name, items_per_box, unit_name, is_active)
SELECT demo.barcode, demo.product_name, 12, 'ชิ้น', TRUE
FROM (
    SELECT 'DEMO-0001' AS barcode, 'สินค้าทดลอง 01' AS product_name
    UNION ALL SELECT 'DEMO-0002', 'สินค้าทดลอง 02'
    UNION ALL SELECT 'DEMO-0003', 'สินค้าทดลอง 03'
    UNION ALL SELECT 'DEMO-0004', 'สินค้าทดลอง 04'
    UNION ALL SELECT 'DEMO-0005', 'สินค้าทดลอง 05'
    UNION ALL SELECT 'DEMO-0006', 'สินค้าทดลอง 06'
    UNION ALL SELECT 'DEMO-0007', 'สินค้าทดลอง 07'
    UNION ALL SELECT 'DEMO-0008', 'สินค้าทดลอง 08'
    UNION ALL SELECT 'DEMO-0009', 'สินค้าทดลอง 09'
    UNION ALL SELECT 'DEMO-0010', 'สินค้าทดลอง 10'
    UNION ALL SELECT 'DEMO-0011', 'สินค้าทดลอง 11'
    UNION ALL SELECT 'DEMO-0012', 'สินค้าทดลอง 12'
    UNION ALL SELECT 'DEMO-0013', 'สินค้าทดลอง 13'
    UNION ALL SELECT 'DEMO-0014', 'สินค้าทดลอง 14'
    UNION ALL SELECT 'DEMO-0015', 'สินค้าทดลอง 15'
) AS demo
WHERE NOT EXISTS (
    SELECT 1
    FROM products AS existing
    WHERE existing.barcode = demo.barcode
);

INSERT INTO stock_lots
    (product_id, lot_code, receive_date, expiry_date, boxes, items_per_box, remaining_qty)
SELECT p.product_id, demo.lot_code, demo.receive_date, demo.expiry_date, 1, 12, 12
FROM (
    SELECT 'DEMO-0001' AS barcode, 'DEMO-LOT-0001' AS lot_code,
           DATE_SUB(CURRENT_DATE, INTERVAL 30 DAY) AS receive_date,
           DATE_SUB(CURRENT_DATE, INTERVAL 5 DAY) AS expiry_date
    UNION ALL SELECT 'DEMO-0002', 'DEMO-LOT-0002',
           DATE_SUB(CURRENT_DATE, INTERVAL 29 DAY), DATE_SUB(CURRENT_DATE, INTERVAL 2 DAY)
    UNION ALL SELECT 'DEMO-0003', 'DEMO-LOT-0003',
           DATE_SUB(CURRENT_DATE, INTERVAL 28 DAY), CURRENT_DATE
    UNION ALL SELECT 'DEMO-0004', 'DEMO-LOT-0004',
           DATE_SUB(CURRENT_DATE, INTERVAL 27 DAY), DATE_ADD(CURRENT_DATE, INTERVAL 3 DAY)
    UNION ALL SELECT 'DEMO-0005', 'DEMO-LOT-0005',
           DATE_SUB(CURRENT_DATE, INTERVAL 26 DAY), DATE_ADD(CURRENT_DATE, INTERVAL 7 DAY)
    UNION ALL SELECT 'DEMO-0006', 'DEMO-LOT-0006',
           DATE_SUB(CURRENT_DATE, INTERVAL 25 DAY), DATE_ADD(CURRENT_DATE, INTERVAL 10 DAY)
    UNION ALL SELECT 'DEMO-0007', 'DEMO-LOT-0007',
           DATE_SUB(CURRENT_DATE, INTERVAL 24 DAY), DATE_ADD(CURRENT_DATE, INTERVAL 14 DAY)
    UNION ALL SELECT 'DEMO-0008', 'DEMO-LOT-0008',
           DATE_SUB(CURRENT_DATE, INTERVAL 23 DAY), DATE_ADD(CURRENT_DATE, INTERVAL 21 DAY)
    UNION ALL SELECT 'DEMO-0009', 'DEMO-LOT-0009',
           DATE_SUB(CURRENT_DATE, INTERVAL 22 DAY), DATE_ADD(CURRENT_DATE, INTERVAL 28 DAY)
    UNION ALL SELECT 'DEMO-0010', 'DEMO-LOT-0010',
           DATE_SUB(CURRENT_DATE, INTERVAL 21 DAY), DATE_ADD(CURRENT_DATE, INTERVAL 30 DAY)
    UNION ALL SELECT 'DEMO-0011', 'DEMO-LOT-0011',
           DATE_SUB(CURRENT_DATE, INTERVAL 20 DAY), DATE_ADD(CURRENT_DATE, INTERVAL 35 DAY)
    UNION ALL SELECT 'DEMO-0012', 'DEMO-LOT-0012',
           DATE_SUB(CURRENT_DATE, INTERVAL 19 DAY), DATE_ADD(CURRENT_DATE, INTERVAL 40 DAY)
    UNION ALL SELECT 'DEMO-0013', 'DEMO-LOT-0013',
           DATE_SUB(CURRENT_DATE, INTERVAL 18 DAY), DATE_ADD(CURRENT_DATE, INTERVAL 60 DAY)
    UNION ALL SELECT 'DEMO-0014', 'DEMO-LOT-0014',
           DATE_SUB(CURRENT_DATE, INTERVAL 17 DAY), DATE_ADD(CURRENT_DATE, INTERVAL 90 DAY)
    UNION ALL SELECT 'DEMO-0015', 'DEMO-LOT-0015',
           DATE_SUB(CURRENT_DATE, INTERVAL 16 DAY), DATE_ADD(CURRENT_DATE, INTERVAL 120 DAY)
) AS demo
INNER JOIN products AS p ON p.barcode = demo.barcode
WHERE NOT EXISTS (
    SELECT 1
    FROM stock_lots AS existing
    WHERE existing.lot_code = demo.lot_code
);

UPDATE products AS p
INNER JOIN stock_lots AS l ON l.product_id = p.product_id
SET p.stock_qty = p.stock_qty + l.received_qty
WHERE p.barcode LIKE 'DEMO-%'
  AND l.lot_code BETWEEN 'DEMO-LOT-0001' AND 'DEMO-LOT-0015'
  AND NOT EXISTS (
      SELECT 1
      FROM stock_movements AS existing
      WHERE existing.lot_id = l.lot_id
        AND existing.movement_type = 'RECEIVE'
  );

INSERT INTO stock_movements (lot_id, movement_type, quantity_change, note)
SELECT l.lot_id, 'RECEIVE', l.received_qty, 'DEMO DATA SEED'
FROM stock_lots AS l
INNER JOIN products AS p ON p.product_id = l.product_id
WHERE p.barcode LIKE 'DEMO-%'
  AND l.lot_code BETWEEN 'DEMO-LOT-0001' AND 'DEMO-LOT-0015'
  AND NOT EXISTS (
      SELECT 1
      FROM stock_movements AS existing
      WHERE existing.lot_id = l.lot_id
        AND existing.movement_type = 'RECEIVE'
  );

COMMIT;
