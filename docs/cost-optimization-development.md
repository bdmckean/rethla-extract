# Cost Optimization During Development

**Version:** 1.0
**Last updated:** 2026-05-28

---

## Overview

This guide covers strategies to minimize cloud costs while developing and testing Rethlasoft Extract before going to production.

**Key insight:** Most development should happen **locally** (free). Cloud servers are only for testing deployment, integration, and staging.

---

## Strategy 1: Develop Locally (Recommended)

### Cost: **$0/month**

**What you do:**
```bash
# All development happens on your laptop
cd backend
uv sync
docker-compose up postgres redis  # Only run services needed

# API (local)
uv run uvicorn app.main:app --reload

# Frontend (local)
cd ../frontend
npm run dev

# Worker (local, native for GPU/MPS)
cd ../backend
uv run python -m app.worker
```

**Benefits:**
- ✅ **Free** - No cloud costs
- ✅ **Fast** - No network latency
- ✅ **Productive** - Hot reload, instant feedback
- ✅ **GPU access** - Use your Mac's Metal/MPS or local NVIDIA GPU

**When to deploy to cloud:**
- Testing deployment scripts
- Integration testing with real DNS/SSL
- Staging for user acceptance testing
- Before going to production

**Recommended workflow:**
- **Weeks 1-8**: 100% local development (Phase 1-4)
- **Week 9**: Deploy to cloud for 1 week, test Phase 5
- **Week 10-12**: Back to local for Phase 6 payment integration
- **Week 13**: Deploy final staging, then production

**Estimated cloud costs:** ~€15-30 total (2 weeks of server time)

---

## Strategy 2: Stop/Start Server (Hetzner Limitation)

### Cost: **Same as running** (not recommended)

**How Hetzner billing works:**
```
Running server (CPX31):     €15.30/month
Stopped server (CPX31):     €15.30/month  ⚠️ NO SAVINGS
```

**Why no savings?**
- Hetzner bills for **reserved resources** (CPU, RAM, disk)
- Stopping a server only stops compute, but reserves the hardware
- You're still charged full price

**Comparison with AWS/GCP:**
- AWS EC2: Stopped instance = only pay for EBS storage (~90% savings)
- Hetzner: Stopped instance = full price (0% savings)

**Conclusion:** ❌ **Don't use stop/start on Hetzner for cost savings**

---

## Strategy 3: Snapshot + Delete + Recreate (Best for Intermittent Use)

### Cost: **€1-2/month** during development

This is the **best strategy** if you need cloud access occasionally but not constantly.

### 3.1 How It Works

```
1. Create server → Set up Coolify → Deploy app
2. Test thoroughly
3. Create snapshot (backup of entire server)
4. Delete server
5. ... develop locally for weeks ...
6. Recreate server from snapshot when needed
7. Repeat
```

### 3.2 Cost Breakdown

**Snapshot storage:**
```
Server: 160GB SSD (CPX31)
Snapshot cost: €0.06/GB/month
Total: 160GB × €0.06 = €9.60/month

Compressed snapshot (typical): ~40-60GB
Actual cost: ~€2.40-3.60/month
```

**Server cost (when running):**
```
Hourly rate: €0.021/hour
Daily rate: €0.50/day
Weekly rate: €3.50/week
```

**Example scenario:**
```
Month 1:
- Week 1: Deploy and test (7 days running) = €3.50
- Week 2-4: Deleted, snapshot only = €2.40 × 3 weeks = €7.20
Total: €10.70 (vs €15.30 always-on)

Savings: 30%
```

### 3.3 Step-by-Step Process

#### Create Snapshot

```bash
# 1. SSH into server
ssh root@YOUR_SERVER_IP

# 2. Stop services gracefully
cd /path/to/app
docker-compose -f docker-compose.production.yml down

# 3. Create snapshot via Hetzner Console
# Console → Servers → Your Server → Snapshots
# Click "Create Snapshot"
# Name: "dev-snapshot-2026-05-28"
# Description: "Coolify installed, app deployed, ready to resume"
# Click "Create Snapshot"
# Wait 2-3 minutes
```

#### Delete Server

```bash
# Hetzner Console → Servers → Your Server
# Actions (⋮) → Delete
# Type server name to confirm: "rethla-platform-01"
# Click "Delete"

# Billing stops immediately (pro-rata refund for unused time)
```

#### Recreate from Snapshot (When Needed)

```bash
# Hetzner Console → Servers → Add Server
# Image → Snapshots → Select "dev-snapshot-2026-05-28"
# Type: CPX31 (same as before)
# Location: Same as before
# SSH Key: Select your key
# Name: rethla-platform-01
# Click "Create & Buy Now"

# Wait 60 seconds

# SSH into new server (NOTE: Different IP address!)
ssh root@NEW_IP_ADDRESS

# Everything is restored:
# - Coolify installed
# - Docker containers configured
# - Database data preserved
# - Environment variables set

# Start services
cd /path/to/app
docker-compose -f docker-compose.production.yml up -d

# Update DNS to new IP (if using custom domain)
```

### 3.4 Automation Script

Save this as `scripts/snapshot-cycle.sh`:

```bash
#!/bin/bash
# Snapshot and delete server for cost savings

set -e

SERVER_NAME="rethla-platform-01"
HCLOUD_TOKEN="your_hetzner_api_token"  # Get from Hetzner Console → Security → API Tokens

echo "📸 Creating snapshot..."
hcloud server create-image $SERVER_NAME \
  --description "Auto snapshot $(date +%Y-%m-%d)" \
  --type snapshot

echo "⏳ Waiting for snapshot to complete..."
sleep 180  # Wait 3 minutes

echo "🗑️  Deleting server..."
hcloud server delete $SERVER_NAME

echo "✅ Done! Server deleted, snapshot saved."
echo "💰 Cost: ~€0.06/GB/month for snapshot storage"
echo "📋 To restore: Use Hetzner Console → Servers → Add Server → Snapshots"
```

**Install Hetzner CLI:**
```bash
# macOS
brew install hcloud

# Linux
wget https://github.com/hetznercloud/cli/releases/download/v1.38.0/hcloud-linux-amd64.tar.gz
tar xvzf hcloud-linux-amd64.tar.gz
sudo mv hcloud /usr/local/bin/

# Authenticate
hcloud context create dev-context
# Paste your API token from Hetzner Console → Security → API Tokens
```

### 3.5 Pros and Cons

**Pros:**
- ✅ ~30-70% cost savings during development
- ✅ Full server state preserved
- ✅ Quick restoration (60 seconds)
- ✅ Can create multiple snapshots (different configs)

**Cons:**
- ❌ IP address changes each time (update DNS)
- ❌ Manual process (create snapshot, delete, recreate)
- ❌ Snapshot costs still apply (~€2-10/month)
- ❌ Not instant (60 sec to recreate)

---

## Strategy 4: Smaller Development Server

### Cost: **€4-9/month** (40-60% savings)

Use a cheaper server type for development, upgrade for production.

### 4.1 Server Tiers

| Server Type | vCPU | RAM | Storage | Cost/month | Use Case |
|-------------|------|-----|---------|------------|----------|
| **CX21** | 2 | 4GB | 40GB | €4.90/mo | Minimal testing |
| **CPX11** | 2 | 2GB | 40GB | €4.15/mo | Ultra-light dev |
| **CPX21** | 3 | 4GB | 80GB | €8.90/mo | **Recommended dev** |
| **CPX31** | 4 | 8GB | 160GB | €15.30/mo | Production |
| **CPX41** | 8 | 16GB | 240GB | €29.70/mo | Multi-app production |

### 4.2 Recommended Approach

**Development phase:**
```bash
# Use CPX21 (€8.90/month)
# - Enough for testing deployment
# - Transcription will be slow (CPU-only)
# - Good for integration testing

Hetzner Console → Servers → Add Server
Type: CPX21
```

**Production:**
```bash
# Create snapshot of CPX21
# Delete CPX21
# Create CPX31 from snapshot
# Upgrade cost: €6.40/month difference
```

**Savings:** €8.90/mo (dev) vs €15.30/mo (full-time) = €6.40/mo saved

### 4.3 Upgrade Process

```bash
# Option A: Snapshot method (recommended)
1. Create snapshot of CPX21
2. Create new CPX31 from snapshot
3. Delete CPX21
Total downtime: 5 minutes

# Option B: Resize (automatic, but limited)
# Hetzner Console → Server → Actions → Resize
# Note: Can only upgrade, not downgrade
# Downtime: 2-3 minutes
```

---

## Strategy 5: Hourly Billing Exploitation

### Cost: **€0.50/day** for testing days

Hetzner bills by the hour, so you can spin up a server for a few hours of testing.

### 5.1 Hourly Rates

| Server | Hourly | 4 hours | 8 hours | 24 hours |
|--------|--------|---------|---------|----------|
| CPX21 | €0.013 | €0.052 | €0.104 | €0.31 |
| CPX31 | €0.021 | €0.084 | €0.168 | €0.50 |

### 5.2 Workflow

```bash
# Monday 9am: Need to test deployment
# → Create server, deploy, test for 4 hours
# → Delete server
# → Cost: €0.084

# Wednesday 2pm: Need to test integration
# → Create from snapshot, test for 2 hours
# → Delete server
# → Cost: €0.042

# Friday: Ship to production
# → Create server, leave running
# → Cost: €15.30/month going forward
```

**Development month costs:**
```
Week 1: 3 testing sessions × 4 hours = €0.25
Week 2: 2 testing sessions × 6 hours = €0.25
Week 3: 1 all-day test = €0.50
Week 4: Deploy to production = €3.50 (7 days pro-rata)
Snapshot storage: €2.40

Total: €6.90 for the month (vs €15.30 always-on)
Savings: 55%
```

---

## Strategy 6: Hybrid Local + Cloud

### Cost: **€0-5/month** during development

**Best practice workflow:**

### 6.1 Phase 1-4 (Local Only)

```bash
# NO cloud costs
# Everything runs locally:

docker-compose up postgres redis  # Services only
uv run uvicorn app.main:app --reload  # API
npm run dev  # Frontend
uv run python -m app.worker  # Worker with local GPU

# Test auth, database, jobs, admin - all locally
# Time: 8-12 weeks
# Cost: $0
```

### 6.2 Phase 5 (Cloud for 1 Week)

```bash
# Week 1: Deploy to test infrastructure
# Create CPX21 server (€8.90/month)
# Install Coolify
# Deploy app
# Test DNS, SSL, deployment process
# Create snapshot

# Week 2: Delete server, continue local development
# Cost: €2.23 (1 week pro-rata) + €2.40 (snapshot) = €4.63
```

### 6.3 Phase 6 (Cloud for Testing)

```bash
# Test Stripe webhooks (requires public URL)
# Recreate server from snapshot (1 day testing)
# Cost: €0.50

# Or use Stripe CLI for local webhook testing (free)
stripe listen --forward-to localhost:8000/api/webhooks/stripe
# Cost: $0
```

### 6.4 Phase 7 (Production)

```bash
# Create production CPX31 server
# Deploy final version
# Leave running
# Cost: €15.30/month
```

**Total development costs:**
```
Phase 1-4 (local): €0
Phase 5 (cloud test): €4.63
Phase 6 (webhook test): €0 (Stripe CLI local)
Phase 7 (production): €15.30/month

Development period (3 months): ~€5 total
Then €15.30/month for production
```

---

## Comparison Table

| Strategy | Dev Cost/Month | Setup Complexity | Best For |
|----------|----------------|------------------|----------|
| **Local only** | €0 | Low | Phase 1-4, most of Phase 6 |
| **Stop/Start** | €15.30 | Low | ❌ Not useful on Hetzner |
| **Snapshot cycle** | €2-10 | Medium | Intermittent cloud testing |
| **Smaller server** | €4-9 | Low | Continuous cloud access needed |
| **Hourly billing** | €0.50/day | Low | Occasional testing days |
| **Hybrid** | €5 total | Medium | **Recommended for this project** |

---

## Recommended Approach for Rethlasoft Extract

Based on your PRD phases and multi-app platform goals:

### Month 1-2: Phase 1-4 (Local Development)
```
Cost: €0/month
Server: None
Work: CLI, UI, Auth, Admin - all local
```

### Month 3: Phase 5 (First Cloud Deploy)
```
Week 1: Create CPX21, install Coolify, deploy = €2.23
Week 2: Delete, snapshot only = €2.40
Week 3: Recreate for testing (1 day) = €0.30
Week 4: Delete, snapshot only = €2.40

Total: €7.33 for the month
```

### Month 4: Phase 6 (Payments)
```
Week 1-3: Stripe local testing (CLI) = €0
Week 4: Cloud testing (2 days) = €1.00
Snapshot storage: €2.40

Total: €3.40 for the month
```

### Month 5: Phase 7 (Production)
```
Create CPX31 production server = €15.30/month ongoing
Delete snapshots (no longer needed) = -€2.40 savings
Add Cloudflare (optional) = €0 (free plan)

Total: €15.30/month
```

**Total development costs: ~€11**
**Production costs: €15.30/month**

---

## Tools for Cost Monitoring

### Hetzner Console

```
Console → Billing → Current Usage
- See daily costs
- Track traffic usage
- Download invoices
```

### Hetzner CLI

```bash
# Install
brew install hcloud

# Check server costs
hcloud server list
hcloud pricing server

# List snapshots
hcloud image list --type snapshot

# Delete old snapshots
hcloud image delete <image-id>
```

### Cost Alert Script

Save as `scripts/check-costs.sh`:

```bash
#!/bin/bash
# Check monthly Hetzner costs

HCLOUD_TOKEN="your_token"

# Get server costs
SERVERS=$(hcloud server list -o json | jq -r '.[] | .server_type.prices[] | select(.location == "nbg1") | .price_monthly.gross')

# Get snapshot costs
SNAPSHOTS=$(hcloud image list --type snapshot -o json | jq -r '.[] | .image_size * 0.06')

# Calculate total
TOTAL=$(echo "$SERVERS + $SNAPSHOTS" | bc)

echo "💰 Estimated monthly costs:"
echo "Servers: €$SERVERS"
echo "Snapshots: €$SNAPSHOTS"
echo "Total: €$TOTAL"

# Alert if over budget
if (( $(echo "$TOTAL > 20" | bc -l) )); then
  echo "⚠️  WARNING: Over €20/month budget!"
fi
```

---

## Alternative: Free Cloud Options for Testing

### 1. Oracle Cloud Free Tier

**Lifetime free:**
- 2x VM instances (AMD, 1 core, 1GB RAM each)
- 200GB storage

**Good for:**
- Testing deployment scripts
- Learning Coolify
- Not suitable for transcription (too slow)

**Setup:**
```
1. Create Oracle Cloud account
2. Launch VM (Ubuntu 22.04)
3. Install Coolify
4. Test deployment
5. Cost: $0/month forever
```

### 2. GitHub Codespaces

**Free tier:**
- 60 hours/month (2 cores, 4GB RAM)
- Good for development environment

**Not suitable for:**
- Coolify (requires persistent server)
- Production deployment

---

## Summary: Best Cost Strategy

For Rethlasoft Extract development:

1. **Months 1-2** (Phase 1-4): 100% local development = **€0**
2. **Month 3** (Phase 5): Snapshot cycle with CPX21 = **~€7**
3. **Month 4** (Phase 6): Mostly local, 2 days cloud testing = **~€3**
4. **Month 5+** (Production): CPX31 always-on = **€15/month**

**Total pre-production costs: ~€10**

**Key principle:**
> "Cloud servers are for deployment testing, not development. Develop locally, deploy occasionally, go to production when ready."

This aligns perfectly with your PRD's learning loop strategy (§1.1) while minimizing unnecessary cloud costs.
