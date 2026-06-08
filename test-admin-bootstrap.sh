#!/bin/bash
# Admin Bootstrap Test Script
# Run this after Docker is started

set -e  # Exit on error

echo "=========================================="
echo "Admin Bootstrap Test"
echo "=========================================="

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Step 1: Check Docker
echo -e "\n${BLUE}Step 1: Checking Docker...${NC}"
if ! docker ps > /dev/null 2>&1; then
    echo -e "${RED}❌ Docker is not running. Please start Docker Desktop and try again.${NC}"
    exit 1
fi
echo -e "${GREEN}✓ Docker is running${NC}"

# Step 2: Start PostgreSQL
echo -e "\n${BLUE}Step 2: Starting PostgreSQL...${NC}"
cd "$(dirname "$0")"
docker-compose up -d postgres
echo "Waiting for PostgreSQL to be ready..."
sleep 5
docker-compose ps postgres
echo -e "${GREEN}✓ PostgreSQL is running${NC}"

# Step 3: Initialize database
echo -e "\n${BLUE}Step 3: Initializing database tables...${NC}"
cd backend
uv run python -c "from app.db import init_db; init_db()"
echo -e "${GREEN}✓ Database initialized${NC}"

# Step 4: Verify .env has bootstrap token
echo -e "\n${BLUE}Step 4: Checking bootstrap token...${NC}"
if grep -q "ADMIN_BOOTSTRAP_TOKEN=bootstrap-secret-token" .env; then
    echo -e "${GREEN}✓ Bootstrap token is set${NC}"
else
    echo -e "${RED}❌ Bootstrap token not found in .env${NC}"
    exit 1
fi

echo -e "\n${BLUE}=========================================="
echo "Setup Complete!"
echo "==========================================${NC}"

echo -e "\n${BLUE}Next Steps:${NC}"
echo "1. Start the backend in a separate terminal:"
echo "   cd backend"
echo "   uv run uvicorn app.main:app --reload"
echo ""
echo "2. Then run: ./test-admin-api.sh"
echo ""
