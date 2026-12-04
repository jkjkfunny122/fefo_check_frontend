USE stocklot_fefo;

-- This migration initializes existing Lot balances in the backroom.
-- Reconcile test inventory before applying it to any database with real stock.
ALTER TABLE stock_lots
    ADD COLUMN lot_code VARCHAR(100) NULL,
    ADD COLUMN shelf_qty BIGINT UNSIGNED NOT NULL DEFAULT 0,
    ADD COLUMN backroom_qty BIGINT UNSIGNED NOT NULL DEFAULT 0,
    ADD COLUMN quarantine_qty BIGINT UNSIGNED NOT NULL DEFAULT 0;

UPDATE stock_lots
SET backroom_qty = remaining_qty,
    lot_code = COALESCE(NULLIF(lot_code, ''), CONCAT('LOT', LPAD(lot_id, 10, '0')));

ALTER TABLE stock_lots
    MODIFY COLUMN lot_code VARCHAR(100) NOT NULL,
    ADD UNIQUE KEY uq_stock_lots_lot_code (lot_code),
    ADD CONSTRAINT chk_stock_lots_location_total CHECK (
        remaining_qty = shelf_qty + backroom_qty + quarantine_qty
    );

ALTER TABLE sales_order_items
    ADD COLUMN lot_code_snapshot VARCHAR(100) NULL;

ALTER TABLE stock_movements
    DROP CHECK chk_stock_movements_quantity,
    MODIFY COLUMN movement_type ENUM('RECEIVE', 'SALE', 'ADJUSTMENT', 'TRANSFER') NOT NULL,
    ADD COLUMN location ENUM('BACKROOM', 'SHELF', 'QUARANTINE') NULL,
    ADD COLUMN from_location ENUM('BACKROOM', 'SHELF', 'QUARANTINE') NULL,
    ADD COLUMN to_location ENUM('BACKROOM', 'SHELF', 'QUARANTINE') NULL,
    ADD CONSTRAINT chk_stock_movements_quantity CHECK (
        (movement_type = 'RECEIVE' AND quantity_change > 0)
        OR (movement_type = 'SALE' AND quantity_change < 0)
        OR (movement_type = 'ADJUSTMENT' AND quantity_change <> 0)
        OR (
            movement_type = 'TRANSFER' AND quantity_change > 0
            AND from_location IS NOT NULL AND to_location IS NOT NULL
            AND from_location <> to_location
        )
    );

UPDATE stock_movements
SET location = 'BACKROOM'
WHERE lot_id IS NOT NULL AND movement_type IN ('RECEIVE', 'ADJUSTMENT');

UPDATE products AS p
LEFT JOIN (
    SELECT product_id, SUM(remaining_qty) AS stock_qty
    FROM stock_lots
    GROUP BY product_id
) AS lots ON lots.product_id = p.product_id
SET p.stock_qty = COALESCE(lots.stock_qty, 0);
