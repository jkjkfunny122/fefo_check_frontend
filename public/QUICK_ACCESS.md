# 🌐 HTML Pages - Quick Access Guide

ระบบ FEFO ได้ถูกตั้งค่า routing เพื่อให้สามารถเข้าถึงหน้า HTML ได้อย่างง่าย

## 🚀 เริ่มต้นใช้งาน

### 1. เริ่มเซิร์ฟเวอร์

```bash
npm start
```

### 2. เข้าถึงหน้า

เปิดเบราว์เซอร์และไปที่:

```
http://localhost:3000/
```

## 📌 URLs ที่สำคัญ

### หน้าแรก (Home)
```
http://localhost:3000/
http://localhost:3000/index.html
```

### เมนูเลือกหน้า (Recommended)
```
http://localhost:3000/pages-directory.html
```

---

## 📊 หน้า HTML ทั้งหมด (8 หน้า)

### 1️⃣ ภาพรวมคลังสินค้า
```
http://localhost:3000/warehouse-overview.html
http://localhost:3000/public/warehouse-overview.html
```
- 📦 สถิติคลังสินค้า
- 📊 KPIs สำคัญ
- ⚠️ สินค้าที่ใกล้หมดอายุ

### 2️⃣ รายการสินค้า
```
http://localhost:3000/product-list.html
http://localhost:3000/public/product-list.html
```
- 📋 รายชื่อสินค้า
- 🏷️ การแบ่งหมวดหมู่
- 🚨 สินค้าหมดสต็อก

### 3️⃣ จัดการ Lot
```
http://localhost:3000/lot-management.html
http://localhost:3000/public/lot-management.html
```
- 📦 สถิติ Lot ทั้งหมด
- 📅 Lot ที่ใกล้หมดอายุ
- ✨ Lot ใหม่ล่าสุด

### 4️⃣ ระบบคิดเงิน
```
http://localhost:3000/billing-system.html
http://localhost:3000/public/billing-system.html
```
- 💳 สถิติการคิดเงิน
- 📈 บิลรายเดือน
- 💰 ส่วนลดและค่าธรรมเนียม

### 5️⃣ บิลขาย
```
http://localhost:3000/sales-invoices.html
http://localhost:3000/public/sales-invoices.html
```
- 📄 บิลขายล่าสุด
- 👥 ลูกค้า Top 10
- 📊 สรุปยอดการขาย

### 6️⃣ รายการตัดจ่าย
```
http://localhost:3000/write-offs.html
http://localhost:3000/public/write-offs.html
```
- ✂️ รายการตัดจ่ายล่าสุด
- 📋 รอการอนุมัติ
- 📈 สถิติรายเดือน

### 7️⃣ ความเคลื่อนไหวสต็อก
```
http://localhost:3000/stock-movements.html
http://localhost:3000/public/stock-movements.html
```
- 📊 เข้า/ออก/ปรับสต็อก
- 📈 Top 10 สินค้า
- 📅 สรุปรายเดือน

### 8️⃣ จัดการผู้ใช้
```
http://localhost:3000/user-management.html
http://localhost:3000/public/user-management.html
```
- 👥 รายชื่อผู้ใช้
- 🏢 แผนกและบทบาท
- 📋 กิจกรรมล่าสุด

---

## 🔍 วิธีการเข้าถึง

### วิธี 1: โดยตรง (แนะนำ) ⭐
```
http://localhost:3000/warehouse-overview.html
http://localhost:3000/product-list.html
http://localhost:3000/lot-management.html
```
- ✅ ง่ายที่สุด
- ✅ รวดเร็ว
- ✅ เก็บ URL ไว้ได้สะดวก

### วิธี 2: ผ่าน /public/ folder
```
http://localhost:3000/public/warehouse-overview.html
http://localhost:3000/public/product-list.html
http://localhost:3000/public/lot-management.html
```
- ✅ ชัดเจนว่าเป็น public file
- ✅ รองรับเหมือนกัน

### วิธี 3: ผ่านเมนูเลือกหน้า
```
http://localhost:3000/pages-directory.html
```
- ✅ เมนู UI ที่เป็นระเบียบ
- ✅ ลิงค์ทั้ง 2 วิธีอยู่ที่นี่
- ✅ แนะนำสำหรับผู้ใช้ใหม่

---

## 📱 URLs ผ่านทีละหน้า

| หน้า | URL โดยตรง | URL /public/ |
|------|-----------|------------|
| Home | `/` | - |
| Pages Menu | `/pages-directory.html` | `/public/pages-directory.html` |
| Warehouse | `/warehouse-overview.html` | `/public/warehouse-overview.html` |
| Products | `/product-list.html` | `/public/product-list.html` |
| Lots | `/lot-management.html` | `/public/lot-management.html` |
| Billing | `/billing-system.html` | `/public/billing-system.html` |
| Invoices | `/sales-invoices.html` | `/public/sales-invoices.html` |
| Write-offs | `/write-offs.html` | `/public/write-offs.html` |
| Movements | `/stock-movements.html` | `/public/stock-movements.html` |
| Users | `/user-management.html` | `/public/user-management.html` |

---

## 🧪 ทดสอบ Routing

### Windows Users
```bash
test-routing.bat
```

### Linux/Mac Users
```bash
bash test-routing.sh
```

---

## 🎯 Recommended Workflow

### สำหรับผู้ใช้ใหม่
```
1. เปิด http://localhost:3000/pages-directory.html
2. คลิกเลือกหน้าที่ต้องการ
3. ใช้งานและท่องเวียน
```

### สำหรับผู้ใช้มีประสบการณ์
```
1. บุ๊กมาร์ก URL ที่ใช้บ่อย
2. เข้าถึงโดยตรง (เร็วที่สุด)
3. ใช้ Ctrl+D เพื่อบุ๊กมาร์ก
```

---

## ✨ Features

### ทุกหน้า
- ✅ Kanit font ตัวใหญ่ชัด
- ✅ Design สวยงาม
- ✅ Responsive mobile-friendly
- ✅ Navigation links
- ✅ Status badges
- ✅ Interactive tables
- ✅ Statistics cards

### Performance
- ✅ Fast loading
- ✅ Minimal dependencies
- ✅ Optimized CSS
- ✅ Static files only

---

## 🔒 Security

### Routing Security
- ✅ Directory traversal prevention
- ✅ Path validation
- ✅ File extension checking
- ✅ Security headers

### Best Practices
- ✅ No external dependencies
- ✅ No JavaScript vulnerabilities
- ✅ Sanitized output
- ✅ CORS-safe

---

## 🐛 Troubleshooting

### ปัญหา: หน้าไม่โหลด

**วิธีแก้:**
```bash
# 1. ตรวจสอบ server ทำงาน
npm start

# 2. ตรวจสอบ port 3000
netstat -an | findstr :3000

# 3. ลองรีสตาร์ท server
# Press Ctrl+C แล้ว npm start อีกครั้ง
```

### ปัญหา: 404 Not Found

**วิธีแก้:**
```
1. ตรวจสอบ file name ถูกต้อง
2. ตรวจสอบ file อยู่ใน public/ folder
3. ตรวจสอบ extension (.html)
4. ใหญ่ / เล็กต้องตรง (Windows: ไม่สำคัญ)
```

### ปัญหา: Styling ไม่โหลด

**วิธีแก้:**
```
1. ล้าง browser cache (Ctrl+Shift+Delete)
2. รีโหลดหน้า (Ctrl+Shift+R)
3. ตรวจสอบ Network tab ใน DevTools
4. ตรวจสอบ CSS paths
```

---

## 📚 Documentation

- 📖 [ROUTING_GUIDE.md](ROUTING_GUIDE.md) - คู่มือ routing โดยละเอียด
- 📖 [PAGES_README.md](PAGES_README.md) - รายละเอียดแต่ละหน้า
- 📖 [app-server.js](../app-server.js) - Server configuration

---

## ✅ Quick Check List

```
✅ Server started (npm start)
✅ Port 3000 available
✅ http://localhost:3000/ opens
✅ Pages load correctly
✅ Styling displays properly
✅ Links work between pages
✅ Tables display data
✅ Mobile responsive works
```

---

## 🎉 Summary

8 หน้า HTML พร้อมใช้งาน:
- ✅ เข้าถึงได้ 2 วิธี
- ✅ Routing ตั้งค่าแล้ว
- ✅ Security ตรวจสอบแล้ว
- ✅ Testing tools พร้อม
- ✅ Ready for Production

**Start now:** `http://localhost:3000/pages-directory.html`

---

**Last Updated**: 2026-12-04  
**Status**: ✅ Ready  
**Support**: All browsers (Chrome, Firefox, Safari, Edge)
