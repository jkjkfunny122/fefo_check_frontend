CREATE DATABASE IF NOT EXISTS stocklot_fefo
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE stocklot_fefo;

CREATE TABLE IF NOT EXISTS products (
    product_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    barcode VARCHAR(64) NOT NULL,
    product_name VARCHAR(255) NOT NULL,
    items_per_box INT UNSIGNED NOT NULL DEFAULT 1,
    stock_qty BIGINT UNSIGNED NOT NULL DEFAULT 0,
    unit_name VARCHAR(50) NOT NULL DEFAULT 'ชิ้น',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    archived_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (product_id),
    UNIQUE KEY uq_products_barcode (barcode),
    KEY idx_products_archived_at (archived_at),
    CONSTRAINT chk_products_items_per_box CHECK (items_per_box > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS users (
    user_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    username VARCHAR(64) NOT NULL,
    display_name VARCHAR(100) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('cashier', 'stocker', 'admin') NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id),
    UNIQUE KEY uq_users_username (username)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS auth_sessions (
    session_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id BIGINT UNSIGNED NOT NULL,
    token_hash CHAR(64) NOT NULL,
    expires_at DATETIME NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (session_id),
    UNIQUE KEY uq_auth_sessions_token_hash (token_hash),
    KEY idx_auth_sessions_expiry (expires_at),
    CONSTRAINT fk_auth_sessions_user
        FOREIGN KEY (user_id) REFERENCES users (user_id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS stock_lots (
    lot_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    product_id BIGINT UNSIGNED NOT NULL,
    lot_code VARCHAR(100) NOT NULL,
    receive_date DATE NOT NULL,
    expiry_date DATE NOT NULL,
    boxes INT UNSIGNED NOT NULL,
    items_per_box INT UNSIGNED NOT NULL,
    archived_at DATETIME NULL,
    archived_by_product BOOLEAN NOT NULL DEFAULT FALSE,
    shelf_qty BIGINT UNSIGNED NOT NULL DEFAULT 0,
    backroom_qty BIGINT UNSIGNED NOT NULL DEFAULT 0,
    quarantine_qty BIGINT UNSIGNED NOT NULL DEFAULT 0,
    received_qty BIGINT UNSIGNED
        GENERATED ALWAYS AS (boxes * items_per_box) STORED,
    remaining_qty BIGINT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (lot_id),
    UNIQUE KEY uq_stock_lots_lot_code (lot_code),
    KEY idx_stock_lots_fefo (product_id, expiry_date, lot_id),
    KEY idx_stock_lots_archived_at (archived_at),
    CONSTRAINT fk_stock_lots_product
        FOREIGN KEY (product_id) REFERENCES products (product_id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT chk_stock_lots_boxes CHECK (boxes > 0),
    CONSTRAINT chk_stock_lots_items_per_box CHECK (items_per_box > 0),
    CONSTRAINT chk_stock_lots_remaining CHECK (remaining_qty <= received_qty),
    CONSTRAINT chk_stock_lots_location_total CHECK (
        remaining_qty = shelf_qty + backroom_qty + quarantine_qty
    )
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sales_orders (
    sales_order_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    external_order_id VARCHAR(100) NOT NULL,
    source VARCHAR(50) NOT NULL,
    status ENUM('COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'COMPLETED',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (sales_order_id),
    UNIQUE KEY uq_sales_orders_external_id (external_order_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sales_order_items (
    sales_order_item_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    sales_order_id BIGINT UNSIGNED NOT NULL,
    product_id BIGINT UNSIGNED NOT NULL,
    barcode_snapshot VARCHAR(64) NOT NULL,
    product_name_snapshot VARCHAR(255) NOT NULL,
    lot_code_snapshot VARCHAR(100) NULL,
    quantity BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (sales_order_item_id),
    KEY idx_sales_order_items_order (sales_order_id),
    KEY idx_sales_order_items_product (product_id),
    CONSTRAINT fk_sales_order_items_order
        FOREIGN KEY (sales_order_id) REFERENCES sales_orders (sales_order_id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_sales_order_items_product
        FOREIGN KEY (product_id) REFERENCES products (product_id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT chk_sales_order_items_quantity CHECK (quantity > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS stock_movements (
    stock_movement_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    lot_id BIGINT UNSIGNED NULL,
    sales_order_item_id BIGINT UNSIGNED NULL,
    movement_type ENUM('RECEIVE', 'SALE', 'ADJUSTMENT', 'TRANSFER') NOT NULL,
    quantity_change BIGINT NOT NULL,
    location ENUM('BACKROOM', 'SHELF', 'QUARANTINE') NULL,
    from_location ENUM('BACKROOM', 'SHELF', 'QUARANTINE') NULL,
    to_location ENUM('BACKROOM', 'SHELF', 'QUARANTINE') NULL,
    note VARCHAR(255) NULL,
    created_by_user_id BIGINT UNSIGNED NULL,
    updated_by_user_id BIGINT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (stock_movement_id),
    KEY idx_stock_movements_lot_created (lot_id, created_at),
    KEY idx_stock_movements_order_item (sales_order_item_id),
    CONSTRAINT fk_stock_movements_lot
        FOREIGN KEY (lot_id) REFERENCES stock_lots (lot_id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_stock_movements_order_item
        FOREIGN KEY (sales_order_item_id) REFERENCES sales_order_items (sales_order_item_id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_stock_movements_created_by
        FOREIGN KEY (created_by_user_id) REFERENCES users (user_id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    CONSTRAINT fk_stock_movements_updated_by
        FOREIGN KEY (updated_by_user_id) REFERENCES users (user_id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    CONSTRAINT chk_stock_movements_quantity CHECK (
        (movement_type = 'RECEIVE' AND quantity_change > 0)
        OR (movement_type = 'SALE' AND quantity_change < 0)
        OR (movement_type = 'ADJUSTMENT' AND quantity_change <> 0)
        OR (
            movement_type = 'TRANSFER' AND quantity_change > 0
            AND from_location IS NOT NULL AND to_location IS NOT NULL
            AND from_location <> to_location
        )
    )
) ENGINE=InnoDB;

-- Product stock_qty and each Lot's remaining_qty are updated together; remaining_qty is split
-- across shelf, backroom, and quarantine locations. Every new sale movement references its Lot.
