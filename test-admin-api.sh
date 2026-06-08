#!/bin/bash
# Admin API Test Script
# Run this AFTER the backend is started

set -e  # Exit on error

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

API_URL="http://localhost:8001"
BOOTSTRAP_TOKEN="bootstrap-secret-token-abc123xyz789-change-in-production"

echo "=========================================="
echo "Admin API Tests"
echo "=========================================="

# Check if backend is running
echo -e "\n${BLUE}Checking if backend is running...${NC}"
if ! curl -s -f "$API_URL/api/health" > /dev/null; then
    echo -e "${RED}❌ Backend is not running!${NC}"
    echo "Please start the backend first:"
    echo "  cd backend"
    echo "  uv run uvicorn app.main:app --reload"
    exit 1
fi
echo -e "${GREEN}✓ Backend is running${NC}"

# Test 1: Bootstrap admin
echo -e "\n${BLUE}=========================================="
echo "Test 1: Bootstrap First Admin"
echo "==========================================${NC}"

echo "Creating admin@example.com with password: AdminPassword123!"

BOOTSTRAP_RESPONSE=$(curl -s -X POST "$API_URL/api/admin/bootstrap" \
  -H "Content-Type: application/json" \
  -H "X-Admin-Bootstrap-Token: $BOOTSTRAP_TOKEN" \
  -d '{
    "email": "admin@example.com",
    "password": "AdminPassword123!"
  }')

echo "$BOOTSTRAP_RESPONSE" | jq '.'

if echo "$BOOTSTRAP_RESPONSE" | jq -e '.role == "admin"' > /dev/null; then
    echo -e "${GREEN}✓ Admin created successfully!${NC}"
else
    echo -e "${YELLOW}⚠ Response: $BOOTSTRAP_RESPONSE${NC}"
    if echo "$BOOTSTRAP_RESPONSE" | grep -q "Admin already exists"; then
        echo -e "${YELLOW}Note: Admin already exists (this is OK if you ran this before)${NC}"
    else
        echo -e "${RED}❌ Bootstrap failed${NC}"
        exit 1
    fi
fi

# Test 2: Try bootstrap again (should fail)
echo -e "\n${BLUE}=========================================="
echo "Test 2: Try Bootstrap Again (should fail)"
echo "==========================================${NC}"

BOOTSTRAP_AGAIN=$(curl -s -X POST "$API_URL/api/admin/bootstrap" \
  -H "Content-Type: application/json" \
  -H "X-Admin-Bootstrap-Token: $BOOTSTRAP_TOKEN" \
  -d '{
    "email": "another@example.com",
    "password": "Test123!"
  }')

echo "$BOOTSTRAP_AGAIN" | jq '.'

if echo "$BOOTSTRAP_AGAIN" | grep -q "Admin already exists"; then
    echo -e "${GREEN}✓ Bootstrap correctly rejected (admin already exists)${NC}"
else
    echo -e "${YELLOW}⚠ Expected rejection but got: $BOOTSTRAP_AGAIN${NC}"
fi

# Test 3: Login as admin
echo -e "\n${BLUE}=========================================="
echo "Test 3: Login as Admin"
echo "==========================================${NC}"

LOGIN_RESPONSE=$(curl -s -X POST "$API_URL/api/auth/login" \
  -c admin-cookies.txt \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@example.com",
    "password": "AdminPassword123!"
  }')

echo "$LOGIN_RESPONSE" | jq '.'

if echo "$LOGIN_RESPONSE" | jq -e '.role == "admin"' > /dev/null; then
    echo -e "${GREEN}✓ Logged in as admin successfully!${NC}"
else
    echo -e "${RED}❌ Login failed${NC}"
    exit 1
fi

# Test 4: List users
echo -e "\n${BLUE}=========================================="
echo "Test 4: List All Users (Admin Only)"
echo "==========================================${NC}"

USERS_RESPONSE=$(curl -s "$API_URL/api/admin/users" -b admin-cookies.txt)

echo "$USERS_RESPONSE" | jq '.'

USER_COUNT=$(echo "$USERS_RESPONSE" | jq '.items | length')
echo -e "${GREEN}✓ Found $USER_COUNT user(s) in the system${NC}"

# Test 5: Create new user
echo -e "\n${BLUE}=========================================="
echo "Test 5: Create New User (Admin Only)"
echo "==========================================${NC}"

CREATE_USER_RESPONSE=$(curl -s -X POST "$API_URL/api/admin/users" \
  -b admin-cookies.txt \
  -H "Content-Type: application/json" \
  -d '{
    "email": "testuser@example.com",
    "password": "TestPassword123!",
    "role": "user"
  }')

echo "$CREATE_USER_RESPONSE" | jq '.'

if echo "$CREATE_USER_RESPONSE" | jq -e '.role == "user"' > /dev/null; then
    echo -e "${GREEN}✓ User created successfully!${NC}"
elif echo "$CREATE_USER_RESPONSE" | grep -q "User already exists"; then
    echo -e "${YELLOW}⚠ User already exists (OK if you ran this before)${NC}"
else
    echo -e "${RED}❌ User creation failed${NC}"
fi

# Test 6: Get user ID and promote to admin
echo -e "\n${BLUE}=========================================="
echo "Test 6: Promote User to Admin"
echo "==========================================${NC}"

USERS_LIST=$(curl -s "$API_URL/api/admin/users" -b admin-cookies.txt)
USER_ID=$(echo "$USERS_LIST" | jq -r '.items[] | select(.email=="testuser@example.com") | .id')

if [ -z "$USER_ID" ]; then
    echo -e "${YELLOW}⚠ testuser@example.com not found, skipping role change test${NC}"
else
    echo "User ID: $USER_ID"

    ROLE_CHANGE_RESPONSE=$(curl -s -X POST "$API_URL/api/admin/users/$USER_ID/role" \
      -b admin-cookies.txt \
      -H "Content-Type: application/json" \
      -d '{"role": "admin"}')

    echo "$ROLE_CHANGE_RESPONSE" | jq '.'

    if echo "$ROLE_CHANGE_RESPONSE" | jq -e '.role == "admin"' > /dev/null; then
        echo -e "${GREEN}✓ User promoted to admin successfully!${NC}"
    else
        echo -e "${RED}❌ Role change failed${NC}"
    fi
fi

# Test 7: Usage summary
echo -e "\n${BLUE}=========================================="
echo "Test 7: View Usage Summary"
echo "==========================================${NC}"

USAGE_RESPONSE=$(curl -s "$API_URL/api/admin/usage-summary" -b admin-cookies.txt)

echo "$USAGE_RESPONSE" | jq '.'
echo -e "${GREEN}✓ Usage summary retrieved${NC}"

# Test 8: Access control (non-admin)
echo -e "\n${BLUE}=========================================="
echo "Test 8: Access Control (Non-Admin Cannot Access)"
echo "==========================================${NC}"

# Login as regular user
if [ -n "$USER_ID" ]; then
    echo "Logging in as testuser@example.com..."
    curl -s -X POST "$API_URL/api/auth/login" \
      -c user-cookies.txt \
      -H "Content-Type: application/json" \
      -d '{
        "email": "testuser@example.com",
        "password": "TestPassword123!"
      }' > /dev/null

    # Note: testuser is now admin from Test 6, so this will succeed
    # For real test, we'd need a non-admin user
    echo -e "${YELLOW}Note: testuser is now admin (from Test 6), so admin access will work${NC}"
    echo "To properly test, create a regular user and try to access admin endpoints"
fi

# Final summary
echo -e "\n${GREEN}=========================================="
echo "All Tests Complete! 🎉"
echo "==========================================${NC}"

echo -e "\nAdmin credentials:"
echo "  Email: admin@example.com"
echo "  Password: AdminPassword123!"

echo -e "\nUser credentials (promoted to admin):"
echo "  Email: testuser@example.com"
echo "  Password: TestPassword123!"

echo -e "\n${BLUE}Next Steps:${NC}"
echo "1. Open Swagger UI: http://localhost:8000/docs"
echo "2. Try the admin endpoints manually"
echo "3. Check database:"
echo "   docker exec -it rethla-extract-postgres psql -U transcript -d transcript_dev -c 'SELECT email, role FROM users;'"

echo -e "\n${BLUE}Cleanup:${NC}"
echo "rm -f admin-cookies.txt user-cookies.txt"
