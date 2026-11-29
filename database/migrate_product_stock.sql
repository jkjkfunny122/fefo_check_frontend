USE stocklot_fefo;

-- Back up the database, then run this once before deploying the product-level stock API.
-- The initial Barcode quantity is copied from each product's current Lot balances.
ALTER TABLE products
    ADD COLUMN stock_qty BIGINT UNSIGNED NOT NULL DEFAULT 0;

UPDATE products AS p
LEFT JOIN (
    SELECT product_id, SUM(remaining_qty) AS stock_qty
    FROM stock_lots
    GROUP BY product_id
) AS lots ON lots.product_id = p.product_id
SET p.stock_qty = COALESCE(lots.stock_qty, 0);
