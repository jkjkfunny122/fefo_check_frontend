# FEFO System - Quick Start Guide

## Setup Instructions

### 1. Prerequisites
- MySQL Server (5.7+) or MariaDB (10.2+) must be installed and running
- Node.js 14+ and npm

### 2. Configuration
Create a `.env` file in the project root:

```bash
# Copy from template
copy .env.example .env
```

Edit `.env` and configure your database:
```
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=stocklot_fefo
```

### 3. Initialize Database

```bash
# Install dependencies
npm install

# Create database and tables
npm run init:db

# Create admin user (interactive or use env variables)
npm run bootstrap:admin
```

### 4. Start the System

```bash
npm start
```

The application will be available at: **http://localhost:3000**

---

## Database Features

✓ **User Management** - Admin, Stocker, Cashier roles
✓ **Product Catalog** - Manage inventory items
✓ **Lot Management** - Track product batches with expiry dates
✓ **FEFO Logic** - First Expired First Out ordering
✓ **Invoice/Sales** - Create and manage sales transactions
✓ **Stock Movements** - Full audit trail of all stock changes
✓ **Write-offs** - Manage disposal of expired/damaged items
✓ **Transactions** - Atomic operations for data consistency

---

## Key Files Created

### Database
- `database/schema.sql` - Complete database schema with 9 tables
- `lib/database.js` - Database connection pool management

### API Routes
- `routes/products.js` - Product management endpoints
- `routes/lots.js` - Lot management endpoints
- `routes/invoices.js` - Sales/invoice management with transactions
- `routes/users.js` - User management endpoints
- `routes/stock-movements.js` - Stock movement tracking
- `routes/writeoffs.js` - Write-off management

### Setup Scripts
- `scripts/init-db.js` - Database initialization
- `scripts/bootstrap-admin.js` - Create admin user

### Documentation
- `DATABASE.md` - Comprehensive database documentation
- `QUICKSTART.md` - This file

---

## API Quick Reference

### Products
```
GET  /api/products              - List all products
POST /api/products              - Create product
PUT  /api/products/:id          - Update product
DELETE /api/products/:id        - Delete product
```

### Lots
```
GET  /api/lots                  - List all lots (sorted by expiry)
POST /api/lots                  - Create lot
GET  /api/lots/product/:id      - Get lots for product
GET  /api/lots/expired/list     - Get expired lots
```

### Invoices
```
GET  /api/invoices              - List invoices
POST /api/invoices              - Create invoice
POST /api/invoices/:id/cancel   - Cancel invoice
```

### Users
```
GET  /api/users                 - List users
POST /api/users                 - Create user
PUT  /api/users/:id             - Update user
```

### Stock Movements
```
GET  /api/stock-movements       - List movements
GET  /api/stock-movements/lot/:id - Movements for lot
POST /api/stock-movements       - Record movement
```

### Write-offs
```
GET  /api/writeoffs             - List write-offs
POST /api/writeoffs             - Create write-off
POST /api/writeoffs/:id/approve - Approve write-off
POST /api/writeoffs/:id/reject  - Reject write-off
```

---

## Common Tasks

### Add a New Product
```bash
curl -X POST http://localhost:3000/api/products \
  -H "Content-Type: application/json" \
  -d '{
    "product_code": "PROD001",
    "product_name": "Example Product",
    "unit_price": 99.99,
    "unit": "pcs"
  }'
```

### Create a Lot
```bash
curl -X POST http://localhost:3000/api/lots \
  -H "Content-Type: application/json" \
  -d '{
    "lot_code": "LOT001",
    "product_id": 1,
    "quantity": 100,
    "expiry_date": "2024-12-31",
    "batch_number": "BATCH123"
  }'
```

### Create an Invoice
```bash
curl -X POST http://localhost:3000/api/invoices \
  -H "Content-Type: application/json" \
  -d '{
    "cashier_id": 1,
    "payment_method": "cash",
    "items": [
      {
        "lot_id": 1,
        "product_id": 1,
        "quantity": 5,
        "unit_price": 99.99,
        "line_total": 499.95
      }
    ]
  }'
```

---

## Troubleshooting

### "Cannot connect to database"
1. Check MySQL is running: `mysql -u root -p`
2. Verify `.env` credentials
3. Check firewall/network settings

### "ENOENT: no such file or directory"
- Run from project root: `cd D:\fefo_check_frontend`

### "Port 3000 already in use"
- Change port in `.env`: `PORT=3001`

### Database errors
- Run initialization again: `npm run init:db`
- Check MySQL user permissions

---

## Production Deployment Checklist

- [ ] Change all default passwords
- [ ] Set `COOKIE_SECURE=true` for HTTPS
- [ ] Review DATABASE.md security notes
- [ ] Enable SSL/TLS for database connection
- [ ] Set up database backups
- [ ] Configure connection pooling limits
- [ ] Add authentication middleware to APIs
- [ ] Set up monitoring/logging

---

## Support

For detailed information, see:
- `DATABASE.md` - Database schema and configuration
- `README.md` - Main project documentation
- `.env.example` - Configuration template

Happy stockkeeping! 📦
