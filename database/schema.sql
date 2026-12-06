-- FEFO Stock Management Database Schema

-- Users Table
CREATE TABLE IF NOT EXISTS users (
  id INT PRIMARY KEY AUTO_INCREMENT,
  username VARCHAR(50) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  display_name VARCHAR(100) NOT NULL,
  role ENUM('admin', 'stocker', 'cashier') NOT NULL DEFAULT 'stocker',
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Products Table
CREATE TABLE IF NOT EXISTS products (
  id INT PRIMARY KEY AUTO_INCREMENT,
  product_code VARCHAR(50) UNIQUE NOT NULL,
  product_name VARCHAR(255) NOT NULL,
  unit_price DECIMAL(10, 2) NOT NULL,
  unit VARCHAR(50),
  description TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Per-product custom label dimensions; products without a row use the application default.
CREATE TABLE IF NOT EXISTS product_label_sizes (
  product_id INT PRIMARY KEY,
  width_mm SMALLINT UNSIGNED NOT NULL,
  height_mm SMALLINT UNSIGNED NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

-- Lots Table
CREATE TABLE IF NOT EXISTS lots (
  id INT PRIMARY KEY AUTO_INCREMENT,
  lot_code VARCHAR(50) UNIQUE NOT NULL,
  product_id INT NOT NULL,
  quantity INT NOT NULL DEFAULT 0,
  expiry_date DATE NOT NULL,
  batch_number VARCHAR(100),
  barcode VARCHAR(100) UNIQUE,
  status ENUM('active', 'closed', 'damaged', 'returned') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  INDEX idx_product_id (product_id),
  INDEX idx_expiry_date (expiry_date),
  INDEX idx_status (status)
);

-- Stock Movement Table (for transaction history)
CREATE TABLE IF NOT EXISTS stock_movements (
  id INT PRIMARY KEY AUTO_INCREMENT,
  lot_id INT NOT NULL,
  movement_type ENUM('receive', 'sold', 'returned', 'adjustment', 'expired') NOT NULL,
  quantity INT NOT NULL,
  user_id INT NOT NULL,
  reference_id INT,
  reference_type VARCHAR(50),
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (lot_id) REFERENCES lots(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
  INDEX idx_lot_id (lot_id),
  INDEX idx_user_id (user_id),
  INDEX idx_created_at (created_at),
  INDEX idx_movement_type (movement_type)
);

-- Sales (Invoices) Table
CREATE TABLE IF NOT EXISTS invoices (
  id INT PRIMARY KEY AUTO_INCREMENT,
  invoice_number VARCHAR(50) UNIQUE NOT NULL,
  cashier_id INT NOT NULL,
  total_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
  payment_method VARCHAR(50),
  status ENUM('completed', 'cancelled') NOT NULL DEFAULT 'completed',
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (cashier_id) REFERENCES users(id) ON DELETE RESTRICT,
  INDEX idx_cashier_id (cashier_id),
  INDEX idx_status (status),
  INDEX idx_created_at (created_at)
);

-- Invoice Items Table
CREATE TABLE IF NOT EXISTS invoice_items (
  id INT PRIMARY KEY AUTO_INCREMENT,
  invoice_id INT NOT NULL,
  lot_id INT NOT NULL,
  product_id INT NOT NULL,
  quantity INT NOT NULL,
  unit_price DECIMAL(10, 2) NOT NULL,
  line_total DECIMAL(12, 2) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
  FOREIGN KEY (lot_id) REFERENCES lots(id) ON DELETE RESTRICT,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT,
  INDEX idx_invoice_id (invoice_id),
  INDEX idx_lot_id (lot_id)
);

-- Stock Write-off (Disposal) Table
CREATE TABLE IF NOT EXISTS writeoffs (
  id INT PRIMARY KEY AUTO_INCREMENT,
  writeoff_code VARCHAR(50) UNIQUE NOT NULL,
  lot_id INT NOT NULL,
  quantity INT NOT NULL,
  reason ENUM('expired', 'damaged', 'adjustment', 'other') NOT NULL,
  notes TEXT,
  user_id INT NOT NULL,
  status ENUM('pending', 'approved', 'rejected', 'returned') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (lot_id) REFERENCES lots(id) ON DELETE RESTRICT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
  INDEX idx_lot_id (lot_id),
  INDEX idx_status (status)
);

-- API Tokens Table (for secure API access)
CREATE TABLE IF NOT EXISTS api_tokens (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  token_hash VARCHAR(255) UNIQUE NOT NULL,
  name VARCHAR(100),
  is_active BOOLEAN DEFAULT TRUE,
  last_used_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user_id (user_id),
  INDEX idx_token_hash (token_hash),
  INDEX idx_is_active (is_active)
);

-- Create Indexes for better performance
CREATE INDEX idx_lot_code ON lots(lot_code);
CREATE INDEX idx_product_code ON products(product_code);
CREATE INDEX idx_invoice_number ON invoices(invoice_number);
CREATE INDEX idx_writeoff_code ON writeoffs(writeoff_code);
