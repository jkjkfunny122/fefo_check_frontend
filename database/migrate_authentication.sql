USE stocklot_fefo;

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

ALTER TABLE products
    ADD COLUMN archived_at DATETIME NULL,
    ADD KEY idx_products_archived_at (archived_at);

ALTER TABLE stock_lots
    ADD COLUMN archived_at DATETIME NULL,
    ADD COLUMN archived_by_product BOOLEAN NOT NULL DEFAULT FALSE,
    ADD KEY idx_stock_lots_archived_at (archived_at);

ALTER TABLE stock_movements
    ADD COLUMN created_by_user_id BIGINT UNSIGNED NULL,
    ADD COLUMN updated_by_user_id BIGINT UNSIGNED NULL,
    ADD CONSTRAINT fk_stock_movements_created_by
        FOREIGN KEY (created_by_user_id) REFERENCES users (user_id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    ADD CONSTRAINT fk_stock_movements_updated_by
        FOREIGN KEY (updated_by_user_id) REFERENCES users (user_id)
        ON UPDATE CASCADE ON DELETE SET NULL;
