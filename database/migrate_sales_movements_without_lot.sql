USE stocklot_fefo;

-- Run once on databases created before sales were tracked at the product level.
ALTER TABLE stock_movements
    MODIFY COLUMN lot_id BIGINT UNSIGNED NULL;
