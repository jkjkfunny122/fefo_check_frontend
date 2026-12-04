#!/bin/bash
# Test script for FEFO HTML routing

echo "🚀 Testing FEFO HTML Page Routing"
echo "=================================="
echo ""

BASE_URL="http://localhost:3000"

# Wait for server to be ready
echo "⏳ Waiting for server to start..."
sleep 2

# Test functions
test_route() {
  local url=$1
  local expected=$2
  
  echo "Testing: $url"
  status=$(curl -s -o /dev/null -w "%{http_code}" "$url")
  
  if [ "$status" = "200" ]; then
    echo "✅ Success (HTTP $status)"
  else
    echo "❌ Failed (HTTP $status)"
  fi
  echo ""
}

# Run tests
echo "📊 Route Tests:"
echo "================"
echo ""

test_route "$BASE_URL/" "Home Page"
test_route "$BASE_URL/index.html" "Index"
test_route "$BASE_URL/warehouse-overview.html" "Warehouse Overview"
test_route "$BASE_URL/product-list.html" "Product List"
test_route "$BASE_URL/lot-management.html" "Lot Management"
test_route "$BASE_URL/billing-system.html" "Billing System"
test_route "$BASE_URL/sales-invoices.html" "Sales Invoices"
test_route "$BASE_URL/write-offs.html" "Write-offs"
test_route "$BASE_URL/stock-movements.html" "Stock Movements"
test_route "$BASE_URL/user-management.html" "User Management"
test_route "$BASE_URL/pages-directory.html" "Pages Directory"

echo ""
echo "📍 Public Folder Tests:"
echo "======================"
echo ""

test_route "$BASE_URL/public/warehouse-overview.html" "/public/warehouse"
test_route "$BASE_URL/public/product-list.html" "/public/product-list"

echo ""
echo "✅ Testing complete!"
echo "Open your browser and visit:"
echo "  🏠 http://localhost:3000/"
echo "  📋 http://localhost:3000/pages-directory.html"
echo "  📦 http://localhost:3000/warehouse-overview.html"
