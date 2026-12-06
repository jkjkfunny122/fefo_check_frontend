# Database Setup Guide

This document explains how to set up and configure the MySQL database for the FEFO system.

## Prerequisites

- MySQL Server 5.7+ or MariaDB 10.2+
- Node.js 14+
- npm

## Configuration

### 1. Environment Variables

Create a `.env` file in the project root (copy from `.env.example`):

```bash
PORT=3000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=stocklot_fefo
BOOTSTRAP_ADMIN_USERNAME=admin
BOOTSTRAP_ADMIN_PASSWORD=admin123
BOOTSTRAP_ADMIN_DISPLAY_NAME=System Admin
COOKIE_SECURE=false
SESSION_DEFAULT_HOURS=24
SESSION_REMEMBER_DAYS=30
```

- `SESSION_DEFAULT_HOURS`: session length when "จำรหัส" is not checked (default 24 hours)
- `SESSION_REMEMBER_DAYS`: session length when "จำรหัส" is checked (default 30 days)

**Important**: Change the `DB_PASSWORD` and admin credentials in production!

## Database Initialization

### Step 1: Create Database and Schema

```bash
npm run init:db
```

This script will:
- Create the database (if it doesn't exist)
- Create all tables with proper relationships
- Set up indexes for performance

### Step 2: Create Admin User

```bash
npm run bootstrap:admin
```

You can also set environment variables to skip prompts:
```bash
BOOTSTRAP_ADMIN_USERNAME=admin BOOTSTRAP_ADMIN_PASSWORD=admin123 npm run bootstrap:admin
```

## Database Schema

### Tables

#### Users
- Stores user accounts with roles (admin, stocker, cashier)
- Password stored as SHA256 hash

#### Products
- Master list of items sold
- Tracks unit price and product details

#### Lots
- Represents a batch of products with specific expiry date
- Tracks quantity and status (active, closed, expired, returned)
- FEFO logic: Get items ordered by expiry_date

#### Stock Movements
- Audit trail of all stock changes
- Types: receive, sold, returned, adjustment, expired
- Links to users for accountability

#### Invoices
- Sales records with line items
- Tracks cashier and payment method
- Can be cancelled with optional refund to stock

#### Invoice Items
- Individual product items in an invoice
- Links to lots for FEFO tracking

#### Write-offs
- Disposal requests for expired/damaged stock
- Workflow: pending → approved/rejected
- Automatic stock deduction on approval

#### API Tokens
- For secure API access (future feature)
- Token hashes stored (not plain tokens)

## Running the System

After database setup:

```bash
npm install
npm start
```

The system will:
1. Connect to the database
2. Build CSS assets
3. Start the server on http://localhost:3000

## API Endpoints

Base URL: `http://localhost:3000/api`

### Products
- `GET /products` - List all products
- `GET /products/:id` - Get product details
- `POST /products` - Create product
- `PUT /products/:id` - Update product
- `DELETE /products/:id` - Delete product

### Lots
- `GET /lots` - List all lots (sorted by expiry date)
- `GET /lots/:id` - Get lot details
- `GET /lots/product/:product_id` - Get lots for a product
- `GET /lots/expired/list` - Get expired lots
- `POST /lots` - Create lot
- `PUT /lots/:id` - Update lot

### Invoices
- `GET /invoices` - List invoices
- `GET /invoices/:id` - Get invoice with items
- `POST /invoices` - Create invoice (with transaction)
- `POST /invoices/:id/cancel` - Cancel invoice

### Users
- `GET /users` - List users
- `GET /users/:id` - Get user details
- `POST /users` - Create user
- `PUT /users/:id` - Update user
- `DELETE /users/:id` - Deactivate user

### Stock Movements
- `GET /stock-movements` - List recent movements
- `GET /stock-movements/lot/:lot_id` - Movements for a lot
- `GET /stock-movements/user/:user_id` - Movements by user
- `POST /stock-movements` - Record movement

### Write-offs
- `GET /writeoffs` - List write-offs
- `GET /writeoffs/:id` - Get write-off details
- `POST /writeoffs` - Create write-off
- `POST /writeoffs/:id/approve` - Approve write-off
- `POST /writeoffs/:id/reject` - Reject write-off

## Backup and Maintenance

### Backup Database
```bash
mysqldump -h localhost -u root -p stocklot_fefo > backup.sql
```

### Restore Database
```bash
mysql -h localhost -u root -p stocklot_fefo < backup.sql
```

## Troubleshooting

### "Cannot connect to database"
- Check MySQL is running
- Verify credentials in `.env`
- Check firewall/network connectivity

### "Database doesn't exist"
- Run `npm run init:db` to create it

### "No users found"
- Run `npm run bootstrap:admin` to create admin user

### "Duplicate entry" errors
- Ensure unique values for: username, product_code, lot_code, barcode

## Performance Optimization

The schema includes indexes on:
- `products.product_code`
- `lots.lot_code`, `expiry_date`, `status`
- `invoices.created_at`, `status`
- `stock_movements.lot_id`, `user_id`, `created_at`

For high-traffic scenarios, consider:
- Database query caching
- Connection pooling (already implemented)
- Archiving old stock movements

## Security Notes

1. **Passwords**: Never commit `.env` with real passwords
2. **API Tokens**: Store tokens securely, only hash is stored in DB
3. **Transactions**: Invoices use transactions to ensure data consistency
4. **Soft Deletes**: Users and products use soft deletes to maintain referential integrity
5. **Role-based Access**: Frontend should enforce admin, stocker, cashier roles

## Future Enhancements

- API authentication middleware
- Scheduled job for expiry notifications
- Database query optimization
- Multi-warehouse support
- Backup automation
- Detailed audit logging
