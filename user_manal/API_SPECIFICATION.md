# FEFO API Specification

Base URL: `http://localhost:3000/api`

---

## Products API

### GET /products
List all active products

**Response:**
```json
[
  {
    "id": 1,
    "product_code": "PROD001",
    "product_name": "Example Product",
    "unit_price": 99.99,
    "unit": "pcs",
    "description": "Product description",
    "is_active": true,
    "created_at": "2024-12-04T...",
    "updated_at": "2024-12-04T..."
  }
]
```

### GET /products/:id
Get single product

**Parameters:** `id` (integer)

### POST /products
Create new product

**Body:**
```json
{
  "product_code": "PROD002",
  "product_name": "New Product",
  "unit_price": 199.99,
  "unit": "pcs",
  "description": "Optional description"
}
```

**Required:** product_code, product_name, unit_price

### PUT /products/:id
Update product

**Body:** Same as POST (description optional)

### DELETE /products/:id
Soft delete product (sets is_active = false)

---

## Lots API

### GET /lots
List all lots ordered by expiry date (FEFO order)

**Response:**
```json
[
  {
    "id": 1,
    "lot_code": "LOT001",
    "product_id": 1,
    "quantity": 100,
    "expiry_date": "2024-12-31",
    "batch_number": "BATCH123",
    "barcode": "LOT001-BARCODE",
    "status": "active",
    "product_name": "Example Product",
    "product_code": "PROD001",
    "unit_price": 99.99,
    "created_at": "2024-12-04T...",
    "updated_at": "2024-12-04T..."
  }
]
```

### GET /lots/:id
Get single lot with product details

### POST /lots
Create new lot

**Body:**
```json
{
  "lot_code": "LOT002",
  "product_id": 1,
  "quantity": 50,
  "expiry_date": "2025-01-31",
  "batch_number": "BATCH124",
  "barcode": "LOT002-BARCODE"
}
```

**Required:** product_id, quantity, expiry_date

`lot_code` is optional. If it is omitted, the server generates one in the form `LOT-YYMMDD-NNNN` (for example `LOT-260612-4821`) and uses it as the `barcode` when no barcode is sent. A supplied `lot_code` is used as-is and must be unique.

### PUT /lots/:id
Update lot details

**Body:**
```json
{
  "quantity": 45,
  "expiry_date": "2025-01-31",
  "batch_number": "BATCH124",
  "status": "active"
}
```

### GET /lots/product/:product_id
Get all active lots for a specific product

### GET /lots/expired/list
Get all expired lots (expiry_date < today)

---

## Invoices API

### GET /invoices
List all invoices with cashier info

**Response:**
```json
[
  {
    "id": 1,
    "invoice_number": "INV-20241204-ABC123",
    "cashier_id": 1,
    "cashier_name": "Cashier Name",
    "total_amount": 499.95,
    "payment_method": "cash",
    "status": "completed",
    "notes": "Optional notes",
    "created_at": "2024-12-04T...",
    "updated_at": "2024-12-04T..."
  }
]
```

### GET /invoices/:id
Get invoice with line items

**Response includes:**
- Invoice header info
- Array of items with product names and lot codes

### POST /invoices
Create invoice (atomic transaction)

**Body:**
```json
{
  "cashier_id": 1,
  "payment_method": "cash",
  "notes": "Optional notes",
  "items": [
    {
      "lot_id": 1,
      "product_id": 1,
      "quantity": 5,
      "unit_price": 99.99,
      "line_total": 499.95
    }
  ]
}
```

**Required:** cashier_id, items (non-empty array)

**Operations:**
1. Generates unique invoice_number
2. Creates invoice record
3. Adds invoice items
4. Deducts quantities from lots
5. Records stock movements
6. All in a single transaction

### POST /invoices/:id/cancel
Cancel invoice. Every item needs an action: return it to its lot or send it to write-off.

**Body:**
```json
{
  "items": [
    { "id": 7, "action": "return" },
    { "id": 8, "action": "dispose" }
  ]
}
```

**Operations:**
1. Sets invoice status to 'cancelled' (400 if any item is missing an action, 409 if already cancelled)
2. `return`: adds the quantity back to its lot and records a 'returned' stock movement
3. `dispose`: records an approved write-off (reason 'other') without changing lot quantities, since the sale already deducted them

---

## Users API

### GET /users
List all users (without password hashes)

**Response:**
```json
[
  {
    "id": 1,
    "username": "admin",
    "display_name": "System Admin",
    "role": "admin",
    "is_active": true,
    "created_at": "2024-12-04T..."
  }
]
```

### GET /users/:id
Get single user

### POST /users
Create new user

**Body:**
```json
{
  "username": "cashier1",
  "password_hash": "sha256_hash_of_password",
  "display_name": "Cashier Name",
  "role": "cashier"
}
```

**Roles:** admin, stocker, cashier (default: stocker)

**Required:** username, password_hash, display_name

### PUT /users/:id
Update user

**Body:**
```json
{
  "display_name": "Updated Name",
  "role": "cashier",
  "is_active": true
}
```

### DELETE /users/:id
Soft deactivate user (sets is_active = false)

---

## Stock Movements API

### GET /stock-movements
List recent stock movements (last 100)

**Response:**
```json
[
  {
    "id": 1,
    "lot_id": 1,
    "movement_type": "sold",
    "quantity": 5,
    "user_id": 1,
    "user_name": "Cashier Name",
    "reference_id": 1,
    "reference_type": "invoice",
    "lot_code": "LOT001",
    "product_name": "Example Product",
    "created_at": "2024-12-04T..."
  }
]
```

**Movement Types:** receive, sold, returned, adjustment, expired

### GET /stock-movements/lot/:lot_id
Get movements for specific lot

### GET /stock-movements/user/:user_id
Get movements recorded by specific user

### POST /stock-movements
Record manual stock movement

**Body:**
```json
{
  "lot_id": 1,
  "movement_type": "adjustment",
  "quantity": -5,
  "user_id": 1,
  "notes": "Physical count adjustment"
}
```

**Required:** lot_id, movement_type, quantity, user_id

### GET /stock-movements/summary/by-type
Get aggregate statistics by movement type

---

## Write-offs API

### GET /writeoffs
List all write-offs

**Response:**
```json
[
  {
    "id": 1,
    "writeoff_code": "WO-20241204-XYZ789",
    "lot_id": 1,
    "quantity": 10,
    "reason": "expired",
    "notes": "Items past expiry date",
    "user_id": 1,
    "user_name": "Stocker Name",
    "status": "approved",
    "lot_code": "LOT001",
    "product_name": "Example Product",
    "created_at": "2024-12-04T...",
    "updated_at": "2024-12-04T..."
  }
]
```

**Status:** pending, approved, rejected

**Reasons:** expired, damaged, adjustment, other

### GET /writeoffs/:id
Get single write-off details

### POST /writeoffs
Create write-off request

**Body:**
```json
{
  "lot_id": 1,
  "quantity": 10,
  "reason": "expired",
  "notes": "Items are past expiry",
  "user_id": 1
}
```

**Required:** lot_id, quantity, reason, user_id

**Status:** Created with status = 'pending'

### POST /writeoffs/:id/approve
Approve write-off and deduct from stock

**Operations:**
1. Sets status to 'approved'
2. Deducts quantity from lot
3. Records stock movement (type = reason)

### POST /writeoffs/:id/reject
Reject write-off

**Operations:**
- Sets status to 'rejected'
- No stock changes

### POST /writeoffs/:id/return-stock
Return an approved write-off's quantity to its lot (for example, an approved write-off or a disposed item from a cancelled bill)

**Operations:**
1. Locks the write-off row. Returns 404 if it does not exist.
2. Returns 409 unless status = 'approved'.
3. Sets status to 'returned'
4. Adds quantity back to the lot
5. Records stock movement (type = 'returned', note = `คืนสต็อกจากการตัดจ่าย <writeoff_code>`)

---

## Barcode API

### GET /api/barcode/:code.svg
Generate barcode SVG

**Parameters:**
- `code`: Alphanumeric code (1-48 chars)

**Returns:** SVG image of Code128 barcode with text

**Example:**
```
GET /api/barcode/LOT001.svg
```

---

## Error Responses

All endpoints return error responses in this format:

```json
{
  "error": "Error message describing what went wrong"
}
```

**Common Status Codes:**
- `200` - Success
- `201` - Created
- `400` - Bad Request (missing/invalid fields)
- `404` - Not Found
- `409` - Conflict (duplicate key)
- `500` - Server Error

---

## Request Headers

All POST/PUT requests should include:
```
Content-Type: application/json
```

---

## Data Validation

### Lot Code Format
- Alphanumeric, underscores, hyphens, periods allowed
- 1-48 characters

### Status Codes
- Invoices: 'completed', 'cancelled'
- Lots: 'active', 'closed', 'expired', 'returned'
- Write-offs: 'pending', 'approved', 'rejected'
- Users: roles are 'admin', 'stocker', 'cashier'

### Quantities
- Always positive integers
- Deductions use negative values in some contexts

---

## Transaction Support

**Transactional Operations:**
1. Create Invoice - Atomic with stock deductions
2. Cancel Invoice - Atomic with refunds
3. Approve Write-off - Atomic with stock update

These operations use database transactions to ensure consistency.

---

## Notes

- All timestamps are ISO 8601 format
- Prices are DECIMAL(10,2) format
- Quantities are integers
- FEFO logic: Always retrieve lots ordered by expiry_date ASC
- Soft deletes preserve audit trail and referential integrity
