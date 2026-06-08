# Database Snapshot Workflow for Development

**Version:** 1.0
**Last updated:** 2026-05-28

---

## Overview

**Key insight:** You don't need to snapshot the entire server (40-160GB). You only need to preserve the **database state** (test users, sample jobs) between deployments.

**Better workflow:**
1. Deploy fresh server for testing
2. Set up test data (users, sample transcriptions)
3. Export PostgreSQL database to local machine (~1-10MB)
4. Delete server
5. Next test: Deploy fresh server → Import database dump
6. **Cost:** No snapshot storage fees

---

## Why This Approach is Better

### Full Server Snapshot (Old Approach)
```
Snapshot size: 40-160GB
Cost: €2.40-9.60/month
Contains:
- OS packages ✓
- Docker images ✓
- Coolify config ✓
- Database (10MB) ✓
- Application code (can get from git) ✗
- Temporary files ✗

Problem: Paying for 160GB when you only need 10MB
```

### Database-Only Export (Your Approach)
```
Export size: 1-10MB (compressed)
Cost: €0 (stored locally or in git)
Contains:
- Users table ✓
- Jobs/transcripts table ✓
- Sessions ✓
- Admin settings ✓

Benefit: Free, fast, version-controlled
```

---

## Phase-by-Phase Workflow

### Phase 1-4: Local Development (No Cloud Needed)

```bash
# Everything runs locally
docker-compose up postgres redis
uv run uvicorn app.main:app --reload

# Your local PostgreSQL already has test data
# No need to export/import anything
# Cost: €0
```

### Phase 5: First Cloud Deployment Test

**Goal:** Test deployment process, DNS, SSL - not long-term testing

**Week 1: Initial deployment test**

```bash
# Day 1: Create server, deploy
# Hetzner Console → Create CPX21 (€8.90/month)
# Install Coolify
# Deploy app
# Test deployment works

# Day 2: Create test users manually
curl -X POST https://api.yourdomain.com/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test1@example.com","password":"Test123!"}'

curl -X POST https://api.yourdomain.com/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test2@example.com","password":"Test123!"}'

# Maybe upload 1-2 test audio files, run transcriptions

# Day 3: Export database
# (See section below for commands)

# Day 4: Delete server
# Hetzner Console → Delete server
# Billing stops

# You now have:
# - database-snapshot.sql (1-5MB) stored locally
# - No ongoing cloud costs
# - Can recreate anytime
```

**Cost for week:** €2.23 (7 days pro-rata)

**Week 2-4: Continue local development**
```bash
# Import the database snapshot to your local PostgreSQL
psql < data/database-snapshot.sql

# Now your local DB has the same test users
# Continue developing locally
# Cost: €0
```

---

## Database Export/Import Commands

### Export Database from Cloud Server

```bash
# SSH into cloud server
ssh root@YOUR_SERVER_IP

# Find PostgreSQL container
docker ps | grep postgres

# Export database to file
docker exec <postgres-container-id> pg_dump -U transcript transcript_prod > /tmp/db-snapshot.sql

# Optional: Compress (reduces from 5MB to ~500KB)
gzip /tmp/db-snapshot.sql

# Exit SSH
exit

# Copy to your local machine
scp root@YOUR_SERVER_IP:/tmp/db-snapshot.sql.gz ~/rethla-extract/data/

# Optional: Add to git (for team sharing)
cd ~/rethla-extract
gunzip data/db-snapshot.sql.gz
git add data/db-snapshot.sql
git commit -m "Add test database snapshot with 2 users"
```

### Import Database to Local PostgreSQL

```bash
# Start local PostgreSQL
cd ~/rethla-extract
docker-compose up -d postgres

# Wait 5 seconds for PostgreSQL to be ready
sleep 5

# Drop existing database (if any) and recreate
docker-compose exec postgres psql -U transcript -c "DROP DATABASE IF EXISTS transcript_dev;"
docker-compose exec postgres psql -U transcript -c "CREATE DATABASE transcript_dev;"

# Import snapshot
docker-compose exec -T postgres psql -U transcript -d transcript_dev < data/db-snapshot.sql

# Verify import
docker-compose exec postgres psql -U transcript -d transcript_dev -c "SELECT email FROM users;"

# Output should show:
#         email
# ----------------------
#  test1@example.com
#  test2@example.com
# (2 rows)
```

### Import Database to Fresh Cloud Server

```bash
# After creating new server and deploying app

# Copy snapshot to cloud server
scp data/db-snapshot.sql root@NEW_SERVER_IP:/tmp/

# SSH into cloud server
ssh root@NEW_SERVER_IP

# Find PostgreSQL container
docker ps | grep postgres

# Import snapshot
docker exec -i <postgres-container-id> psql -U transcript transcript_prod < /tmp/db-snapshot.sql

# Verify
docker exec <postgres-container-id> psql -U transcript -d transcript_prod -c "SELECT email FROM users;"

# Clean up
rm /tmp/db-snapshot.sql
```

---

## Automated Scripts

### Export Script

Save as `scripts/export-db.sh`:

```bash
#!/bin/bash
# Export database from cloud server

set -e

if [ -z "$1" ]; then
  echo "Usage: ./export-db.sh <server-ip>"
  echo "Example: ./export-db.sh 192.0.2.10"
  exit 1
fi

SERVER_IP=$1
TIMESTAMP=$(date +%Y%m%d-%H%M%S)
OUTPUT_DIR="data/snapshots"

echo "📦 Exporting database from $SERVER_IP..."

# Create output directory
mkdir -p $OUTPUT_DIR

# Export database via SSH
ssh root@$SERVER_IP "docker exec \$(docker ps -qf name=postgres) pg_dump -U transcript transcript_prod" > $OUTPUT_DIR/db-$TIMESTAMP.sql

# Compress
gzip $OUTPUT_DIR/db-$TIMESTAMP.sql

# Also create a "latest" copy
cp $OUTPUT_DIR/db-$TIMESTAMP.sql.gz $OUTPUT_DIR/db-latest.sql.gz

echo "✅ Exported to: $OUTPUT_DIR/db-$TIMESTAMP.sql.gz"
echo "📊 Size: $(du -h $OUTPUT_DIR/db-$TIMESTAMP.sql.gz | cut -f1)"
echo ""
echo "To import locally:"
echo "  gunzip -c $OUTPUT_DIR/db-latest.sql.gz | docker-compose exec -T postgres psql -U transcript transcript_dev"
```

Make executable:
```bash
chmod +x scripts/export-db.sh
```

Usage:
```bash
./scripts/export-db.sh 192.0.2.10
```

### Import Script (Local)

Save as `scripts/import-db-local.sh`:

```bash
#!/bin/bash
# Import database snapshot to local PostgreSQL

set -e

SNAPSHOT_FILE="${1:-data/snapshots/db-latest.sql.gz}"

if [ ! -f "$SNAPSHOT_FILE" ]; then
  echo "❌ Snapshot file not found: $SNAPSHOT_FILE"
  echo "Usage: ./import-db-local.sh [path-to-snapshot.sql.gz]"
  exit 1
fi

echo "📥 Importing database from $SNAPSHOT_FILE..."

# Start PostgreSQL if not running
docker-compose up -d postgres

echo "⏳ Waiting for PostgreSQL to be ready..."
sleep 5

# Drop and recreate database
echo "🗑️  Dropping existing database..."
docker-compose exec postgres psql -U transcript -c "DROP DATABASE IF EXISTS transcript_dev;" 2>/dev/null || true
docker-compose exec postgres psql -U transcript -c "CREATE DATABASE transcript_dev;"

# Import
echo "📥 Importing data..."
gunzip -c $SNAPSHOT_FILE | docker-compose exec -T postgres psql -U transcript -d transcript_dev

# Verify
echo ""
echo "✅ Import complete!"
echo "📊 Database stats:"
docker-compose exec postgres psql -U transcript -d transcript_dev -c "
  SELECT 'Users' as table_name, COUNT(*) as count FROM users
  UNION ALL
  SELECT 'Jobs', COUNT(*) FROM extraction_jobs;
"
```

Make executable:
```bash
chmod +x scripts/import-db-local.sh
```

Usage:
```bash
./scripts/import-db-local.sh
# Or specify file:
./scripts/import-db-local.sh data/snapshots/db-20260528.sql.gz
```

### Import Script (Cloud)

Save as `scripts/import-db-cloud.sh`:

```bash
#!/bin/bash
# Import database snapshot to cloud server

set -e

if [ -z "$1" ]; then
  echo "Usage: ./import-db-cloud.sh <server-ip> [snapshot-file]"
  echo "Example: ./import-db-cloud.sh 192.0.2.10"
  exit 1
fi

SERVER_IP=$1
SNAPSHOT_FILE="${2:-data/snapshots/db-latest.sql.gz}"

if [ ! -f "$SNAPSHOT_FILE" ]; then
  echo "❌ Snapshot file not found: $SNAPSHOT_FILE"
  exit 1
fi

echo "📤 Uploading snapshot to $SERVER_IP..."
gunzip -c $SNAPSHOT_FILE | ssh root@$SERVER_IP "cat > /tmp/db-snapshot.sql"

echo "📥 Importing to PostgreSQL..."
ssh root@$SERVER_IP "docker exec -i \$(docker ps -qf name=postgres) psql -U transcript transcript_prod < /tmp/db-snapshot.sql"

echo "🧹 Cleaning up..."
ssh root@$SERVER_IP "rm /tmp/db-snapshot.sql"

echo "✅ Import complete!"
echo ""
echo "Verify with:"
echo "  ssh root@$SERVER_IP 'docker exec \$(docker ps -qf name=postgres) psql -U transcript -d transcript_prod -c \"SELECT email FROM users;\"'"
```

Make executable:
```bash
chmod +x scripts/import-db-cloud.sh
```

Usage:
```bash
./scripts/import-db-cloud.sh 192.0.2.10
```

---

## Typical Development Cycle

### Cycle 1: Initial Cloud Test

```bash
# 1. Create server (CPX21)
# Hetzner Console → Create server

# 2. Deploy app
# Follow coolify-deployment-guide.md

# 3. Create test data
# Register users, run test jobs

# 4. Export database
./scripts/export-db.sh 192.0.2.10
# Output: data/snapshots/db-20260528-143022.sql.gz (1.2 MB)

# 5. Delete server
# Hetzner Console → Delete server

# 6. Continue local development
./scripts/import-db-local.sh
# Now local DB has test users

# Cost: €2.23 for 1 week
```

### Cycle 2: Second Cloud Test (2 weeks later)

```bash
# 1. Create fresh server (CPX21)
# Hetzner Console → Create server (new IP: 192.0.2.25)

# 2. Deploy app
# Same Coolify process

# 3. Import previous database snapshot
./scripts/import-db-cloud.sh 192.0.2.25
# Test users are back!

# 4. Test new features with existing users

# 5. Export updated database (if needed)
./scripts/export-db.sh 192.0.2.25

# 6. Delete server
# Hetzner Console → Delete server

# Cost: €0.50 (2 days testing)
```

### Cycle 3+: Iterate

```bash
# Repeat cycle 2 whenever you need to test cloud deployment
# Each cycle: Fresh server → Import DB → Test → Export → Delete
# Cost per cycle: €0.30-0.50 (1-2 days)
```

---

## Database Snapshot Size Estimates

Typical sizes for development:

| Data | Rows | Uncompressed | Compressed (gzip) |
|------|------|--------------|-------------------|
| **Minimal** | | | |
| 5 users | 5 | 5 KB | 1 KB |
| 0 jobs | 0 | 0 KB | 0 KB |
| **Subtotal** | | **5 KB** | **1 KB** |
| | | | |
| **Light testing** | | | |
| 10 users | 10 | 10 KB | 2 KB |
| 20 jobs | 20 | 50 KB | 10 KB |
| **Subtotal** | | **60 KB** | **12 KB** |
| | | | |
| **Heavy testing** | | | |
| 50 users | 50 | 50 KB | 10 KB |
| 100 jobs | 100 | 500 KB | 100 KB |
| **Subtotal** | | **550 KB** | **110 KB** |

**Compared to full server snapshot:**
- Database: 0.1-1 MB
- Full server: 40,000 MB
- **Ratio: 40,000x smaller**

---

## Git Integration (Optional)

### Should You Commit Database Snapshots?

**Commit to git if:**
- ✅ Snapshots are small (<1 MB)
- ✅ Team needs shared test data
- ✅ No sensitive data (test users only)
- ✅ Want version-controlled test fixtures

**Don't commit if:**
- ❌ Contains real user data
- ❌ Contains API keys or secrets
- ❌ Files are large (>1 MB)

### .gitignore Setup

```bash
# .gitignore

# Don't commit individual timestamped snapshots
data/snapshots/db-*.sql.gz

# DO commit the "seed" or "fixtures" snapshot
!data/snapshots/db-seed.sql.gz
!data/snapshots/db-fixtures.sql.gz
```

### Creating a Seed Database

```bash
# 1. Start fresh local database
docker-compose up -d postgres
sleep 5

# 2. Run migrations
docker-compose exec api alembic upgrade head

# 3. Create seed data via API or SQL
docker-compose exec postgres psql -U transcript -d transcript_dev << 'EOF'
-- Create test users
INSERT INTO users (id, email, password_hash, full_name, is_active, created_at)
VALUES
  (gen_random_uuid(), 'admin@test.com', '$2b$12$...', 'Admin User', true, NOW()),
  (gen_random_uuid(), 'user@test.com', '$2b$12$...', 'Test User', true, NOW());
EOF

# 4. Export as seed
docker-compose exec postgres pg_dump -U transcript transcript_dev | gzip > data/snapshots/db-seed.sql.gz

# 5. Commit
git add data/snapshots/db-seed.sql.gz
git commit -m "Add seed database with 2 test users"

# Team members can now:
./scripts/import-db-local.sh data/snapshots/db-seed.sql.gz
```

---

## Comparison: Your Approach vs Full Snapshots

### Your Approach (Database Export)

**Workflow:**
```
Create server → Deploy → Create test data → Export DB (1MB) → Delete server
Cost per cycle: €0.30-2.00 (1-7 days)
Storage: 1-10 MB local (free)
```

**Pros:**
- ✅ No snapshot storage costs (€0)
- ✅ Tiny files (easy to share/version control)
- ✅ Fast import/export (seconds)
- ✅ Works with any server size
- ✅ Fresh OS/packages each deployment
- ✅ Can commit to git

**Cons:**
- ❌ Need to redeploy app each time (but this is good for testing deployment!)
- ❌ Manual export/import step (but we have scripts)

### Full Server Snapshots

**Workflow:**
```
Create server → Deploy → Snapshot (160GB) → Delete server → Recreate from snapshot
Cost per month: €2.40-9.60 (snapshot storage)
Storage: 40-160 GB on Hetzner
```

**Pros:**
- ✅ Everything preserved (OS, packages, config)
- ✅ Fast recreation (60 seconds)

**Cons:**
- ❌ Ongoing storage costs
- ❌ Huge files (can't version control)
- ❌ Can't share easily
- ❌ Stale packages (security risk)
- ❌ Doesn't test fresh deployment

---

## Summary: Your Approach is Correct

You identified the key insight:

> "I will only need to snapshot the db... The snapshot should only have a couple of test users."

**This is the right approach because:**

1. **Early development:** No snapshots needed, pure local testing
2. **Cloud testing:** Export just the database (1-10 MB), free to store
3. **Fresh deployments:** Each test validates deployment process
4. **Cost:** €0 storage fees vs €2-10/month for full snapshots
5. **Flexibility:** Database files can be versioned, shared, committed to git

**Updated cost projection:**
```
Phase 1-4 (local): €0
Phase 5 (1 week cloud): €2.23
Phase 6 (2 days cloud): €0.50
Total development: €2.73

vs €10-30 with full server snapshots
```

**Recommendation:** Use the scripts provided above for your database export/import workflow. No need for full server snapshots during development.
