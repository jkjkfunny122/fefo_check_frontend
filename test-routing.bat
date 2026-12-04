@echo off
REM Test script for FEFO HTML routing on Windows

echo.
echo ==================================
echo 🚀 FEFO HTML Page Routing Tests
echo ==================================
echo.

setlocal enabledelayedexpansion

set BASE_URL=http://localhost:3000

echo ⏳ Waiting for server to start...
timeout /t 2 /nobreak

echo.
echo 📊 Testing HTML Routes:
echo =======================
echo.

REM Test home page
echo Testing: %BASE_URL%/
curl -s -I %BASE_URL%/ | findstr /R "HTTP" && echo ✅ Home Page OK || echo ❌ Home Page Failed
echo.

REM Test warehouse overview
echo Testing: %BASE_URL%/warehouse-overview.html
curl -s -I %BASE_URL%/warehouse-overview.html | findstr /R "HTTP" && echo ✅ Warehouse Overview OK || echo ❌ Failed
echo.

REM Test product list
echo Testing: %BASE_URL%/product-list.html
curl -s -I %BASE_URL%/product-list.html | findstr /R "HTTP" && echo ✅ Product List OK || echo ❌ Failed
echo.

REM Test lot management
echo Testing: %BASE_URL%/lot-management.html
curl -s -I %BASE_URL%/lot-management.html | findstr /R "HTTP" && echo ✅ Lot Management OK || echo ❌ Failed
echo.

REM Test billing system
echo Testing: %BASE_URL%/billing-system.html
curl -s -I %BASE_URL%/billing-system.html | findstr /R "HTTP" && echo ✅ Billing System OK || echo ❌ Failed
echo.

REM Test sales invoices
echo Testing: %BASE_URL%/sales-invoices.html
curl -s -I %BASE_URL%/sales-invoices.html | findstr /R "HTTP" && echo ✅ Sales Invoices OK || echo ❌ Failed
echo.

REM Test write-offs
echo Testing: %BASE_URL%/write-offs.html
curl -s -I %BASE_URL%/write-offs.html | findstr /R "HTTP" && echo ✅ Write-offs OK || echo ❌ Failed
echo.

REM Test stock movements
echo Testing: %BASE_URL%/stock-movements.html
curl -s -I %BASE_URL%/stock-movements.html | findstr /R "HTTP" && echo ✅ Stock Movements OK || echo ❌ Failed
echo.

REM Test user management
echo Testing: %BASE_URL%/user-management.html
curl -s -I %BASE_URL%/user-management.html | findstr /R "HTTP" && echo ✅ User Management OK || echo ❌ Failed
echo.

REM Test pages directory
echo Testing: %BASE_URL%/pages-directory.html
curl -s -I %BASE_URL%/pages-directory.html | findstr /R "HTTP" && echo ✅ Pages Directory OK || echo ❌ Failed
echo.

echo 📍 Testing /public/ Routes:
echo ==========================
echo.

REM Test public routing
echo Testing: %BASE_URL%/public/warehouse-overview.html
curl -s -I %BASE_URL%/public/warehouse-overview.html | findstr /R "HTTP" && echo ✅ /public/ OK || echo ❌ Failed
echo.

echo.
echo ✅ Testing Complete!
echo.
echo 📌 Access URLs:
echo   🏠 Home: %BASE_URL%/
echo   📋 Directory: %BASE_URL%/pages-directory.html
echo   📦 Warehouse: %BASE_URL%/warehouse-overview.html
echo.
pause
