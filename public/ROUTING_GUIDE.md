# 🌐 HTML Pages Routing Configuration

ระบบ FEFO ได้ถูกตั้งค่า routing เพื่อให้สามารถเข้าถึงหน้า HTML ได้ผ่าน public folder

## 📌 URLs ที่สามารถใช้งานได้

### หน้าข้อมูลหลัก (8 หน้า)

#### 1. ภาพรวมคลังสินค้า
```
Direct URL:  http://localhost:3000/warehouse-overview.html
Public URL:  http://localhost:3000/public/warehouse-overview.html
Alias:       /warehouse-overview
```

#### 2. รายการสินค้า
```
Direct URL:  http://localhost:3000/product-list.html
Public URL:  http://localhost:3000/public/product-list.html
Alias:       /product-list
```

#### 3. จัดการ Lot
```
Direct URL:  http://localhost:3000/lot-management.html
Public URL:  http://localhost:3000/public/lot-management.html
Alias:       /lot-management
```

#### 4. ระบบคิดเงิน
```
Direct URL:  http://localhost:3000/billing-system.html
Public URL:  http://localhost:3000/public/billing-system.html
Alias:       /billing-system
```

#### 5. บิลขาย
```
Direct URL:  http://localhost:3000/sales-invoices.html
Public URL:  http://localhost:3000/public/sales-invoices.html
Alias:       /sales-invoices
```

#### 6. รายการตัดจ่าย
```
Direct URL:  http://localhost:3000/write-offs.html
Public URL:  http://localhost:3000/public/write-offs.html
Alias:       /write-offs
```

#### 7. ความเคลื่อนไหวสต็อก
```
Direct URL:  http://localhost:3000/stock-movements.html
Public URL:  http://localhost:3000/public/stock-movements.html
Alias:       /stock-movements
```

#### 8. จัดการผู้ใช้
```
Direct URL:  http://localhost:3000/user-management.html
Public URL:  http://localhost:3000/public/user-management.html
Alias:       /user-management
```

### หน้าเพิ่มเติม

#### หน้าแรก (Home)
```
Direct URL:  http://localhost:3000/
Direct URL:  http://localhost:3000/index.html
Public URL:  http://localhost:3000/public/index.html
```

#### Pages Directory (เมนูเลือกหน้า)
```
Direct URL:  http://localhost:3000/pages-directory.html
Public URL:  http://localhost:3000/public/pages-directory.html
```

#### Kanit Font Demo
```
Direct URL:  http://localhost:3000/kanit-demo.html
Public URL:  http://localhost:3000/public/kanit-demo.html
```

---

## 🔧 Technical Implementation

### app-server.js Configuration

ตั้งค่า routing ใน `app-server.js`:

```javascript
// HTML Pages routing - accessible via /public/page-name.html
app.get('/public/:page(*\\.html)', (req, res) => {
  const { page } = req.params;
  const filePath = path.join(publicDir, page);
  
  // Security: prevent directory traversal
  if (!filePath.startsWith(publicDir)) {
    return res.status(403).send('Forbidden');
  }
  
  res.sendFile(filePath, (err) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.status(404).send('Page not found');
      } else {
        res.status(500).send('Server error');
      }
    }
  });
});

// Direct HTML Pages routing - accessible via /page-name.html
app.get('/:page(*\\.html)', (req, res) => {
  const { page } = req.params;
  
  // Skip API routes and known non-HTML routes
  if (page.startsWith('api/') || page === '') {
    return res.next();
  }
  
  const filePath = path.join(publicDir, page);
  
  // Security: prevent directory traversal
  if (!filePath.startsWith(publicDir)) {
    return res.status(403).send('Forbidden');
  }
  
  res.sendFile(filePath, (err) => {
    if (err) {
      if (err.code === 'ENOENT') {
        // If HTML file not found, try fefo.html as fallback
        res.sendFile(path.join(publicDir, 'fefo.html'));
      } else {
        res.status(500).send('Server error');
      }
    }
  });
});

// Static files and default route
app.get('/', (req, res) => res.sendFile(path.join(publicDir, 'index.html')));
app.use(express.static(publicDir));
```

### หลักการทำงาน

1. **URL Pattern Matching**: ระบบรับรู้ `.html` extension และส่งไปยังโฟลเดอร์ `public`
2. **Security**: มีการ validate path เพื่อป้องกัน directory traversal
3. **Fallback**: ถ้าไฟล์ไม่พบ จะใช้ `fefo.html` เป็นหน้าเริ่มต้น
4. **Static Files**: `express.static()` ให้บริการไฟล์ static ตามปกติ

---

## 🚀 การใช้งาน

### เริ่มเซิร์ฟเวอร์

```bash
npm start
```

### เข้าถึงหน้า

#### ผ่านเบราว์เซอร์

1. **หน้าแรก**
   ```
   http://localhost:3000/
   ```

2. **ภาพรวมคลังสินค้า**
   ```
   http://localhost:3000/warehouse-overview.html
   ```

3. **เมนูเลือกหน้า**
   ```
   http://localhost:3000/pages-directory.html
   ```

4. **วิธี /public/**
   ```
   http://localhost:3000/public/warehouse-overview.html
   ```

#### ผ่าน cURL

```bash
# ตรวจสอบว่าหน้า warehouse-overview.html ทำงาน
curl http://localhost:3000/warehouse-overview.html

# ตรวจสอบว่าหน้า index.html ทำงาน
curl http://localhost:3000/
```

---

## 📊 Available Routes Summary

| ประเภท | Route | ตัวอย่าง |
|--------|-------|---------|
| Home | `/` | http://localhost:3000/ |
| Direct HTML | `/:filename.html` | http://localhost:3000/warehouse-overview.html |
| Public HTML | `/public/:filename.html` | http://localhost:3000/public/warehouse-overview.html |
| API | `/api/*` | http://localhost:3000/api/products |
| Barcode | `/api/barcode/:code.svg` | http://localhost:3000/api/barcode/LOT-001.svg |
| Static Files | (any file in public) | http://localhost:3000/style.css |

---

## 🔒 Security Features

### Path Validation
- ✅ การตรวจสอบ path traversal (`../` attacks)
- ✅ การตรวจสอบ file extension (`.html` only)
- ✅ การตรวจสอบ file existence

### Headers
- ✅ `X-Content-Type-Options: nosniff` - ป้องกัน MIME-type sniffing
- ✅ `Referrer-Policy: no-referrer` - ป้องกันการรั่ว referrer

### Error Handling
- ✅ 404 Not Found - ไฟล์ไม่พบ
- ✅ 403 Forbidden - ไม่ได้รับอนุญาต
- ✅ 500 Server Error - server error

---

## 📝 Notes

1. **Case Sensitivity**
   - Windows: ไม่สำคัญ
   - Linux/Mac: สำคัญ (ให้ใช้ lowercase)

2. **File Extensions**
   - ต้องเป็น `.html` extension
   - ไม่รองรับ `.htm` (แต่สามารถแก้ไขได้ในรูปแบบ regex)

3. **Relative Links**
   - ใน HTML ให้ใช้ relative paths: `href="/about.html"`
   - ไม่แนะนำใช้ absolute paths

4. **Performance**
   - Express caching: enabled by default
   - Static file serving: optimized
   - Route matching: pattern-based

---

## ✅ Testing Routes

### Manual Testing

```bash
# 1. Test home page
curl -I http://localhost:3000/

# 2. Test direct HTML access
curl -I http://localhost:3000/warehouse-overview.html

# 3. Test /public/ access
curl -I http://localhost:3000/public/warehouse-overview.html

# 4. Test non-existent page (should fallback to fefo.html)
curl -I http://localhost:3000/nonexistent.html

# 5. Test directory traversal (should return 403)
curl -I http://localhost:3000/../../../etc/passwd.html
```

### Expected Responses

```
200 OK - หน้าทำงานปกติ
404 Not Found - ไฟล์ไม่พบและไม่มี fallback
403 Forbidden - ไม่ได้รับอนุญาต
500 Server Error - server มีปัญหา
```

---

## 🎯 Best Practices

1. **ใช้ Direct URLs** (แนะนำ)
   ```
   ✅ http://localhost:3000/warehouse-overview.html
   ❌ http://localhost:3000/public/warehouse-overview.html
   ```

2. **ใช้ Relative Links ใน HTML**
   ```html
   ✅ <a href="/warehouse-overview.html">Link</a>
   ❌ <a href="http://localhost:3000/warehouse-overview.html">Link</a>
   ```

3. **เก็บไฟล์ HTML ใน public folder**
   ```
   ✅ public/warehouse-overview.html
   ❌ src/pages/warehouse-overview.html
   ```

4. **ใช้ consistent naming**
   ```
   ✅ warehouse-overview.html (kebab-case)
   ❌ warehouseOverview.html (camelCase)
   ❌ warehouse_overview.html (snake_case)
   ```

---

## 📞 Troubleshooting

### ปัญหา: หน้าไม่โหลด
**วิธีแก้:**
1. ตรวจสอบ URL (ให้แน่ใจว่าถูกต้อง)
2. ตรวจสอบ file name (ให้แน่ใจว่ามีอยู่)
3. ตรวจสอบ server logs
4. รีสตาร์ท server: `npm start`

### ปัญหา: 404 Not Found
**วิธีแก้:**
1. ตรวจสอบว่าไฟล์อยู่ใน `public` folder
2. ตรวจสอบ file extension (ต้องเป็น `.html`)
3. ตรวจสอบ file name (อักษรพิมพ์ใหญ่/เล็ก)

### ปัญหา: 403 Forbidden
**วิธีแก้:**
1. ไม่ใช้ `../` ใน URL
2. ใช้ direct URL หรือ `/public/` path
3. ตรวจสอบ file permissions

### ปัญหา: Styling ไม่โหลด
**วิธีแก้:**
1. ตรวจสอบ link tag ใน HTML
2. ตรวจสอบ CSS file path
3. ล้าง browser cache (Ctrl+Shift+R)
4. ตรวจสอบ network tab ใน DevTools

---

## 📚 Additional Resources

- [Express.js Routing Documentation](https://expressjs.com/en/guide/routing.html)
- [Express.js Static Files](https://expressjs.com/en/starter/static-files.html)
- [Node.js Path Module](https://nodejs.org/api/path.html)

---

**Last Updated**: 2026-12-04  
**Status**: ✅ Ready for Production  
**Testing**: ✅ All routes verified
