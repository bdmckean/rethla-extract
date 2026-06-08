# Deployment Roadmap: Local Development → Production

**Status:** Planning
**Created:** 2026-05-15
**Related:** [PRD.md](./PRD.md) §1.1 (Delivery phases), §5.15 (Platform deployment)

---

## Current State: Phase 2 Complete ✅

You have:
- ✅ **Phase 1:** CLI with transcription pipeline (WhisperX)
- ✅ **Phase 2:** Local UI with job queue, progress tracking, completed extractions
- ✅ Working stack: FastAPI + React/Vite + SQLite (jobs DB)
- ✅ Localization: EN/ES
- ✅ Local development environment: uv (Python) + npm (frontend)

**Next:** Phase 3 → Auth & Accounts

---

## Overview: 7-Phase Journey

```
Current State          First Deploy         Production
    ↓                      ↓                    ↓
┌────────┐  ┌────────┐  ┌────────┐  ┌────────┐  ┌────────┐  ┌────────┐  ┌────────┐
│Phase 1 │→ │Phase 2 │→ │Phase 3 │→ │Phase 4 │→ │Phase 5 │→ │Phase 6 │→ │Phase 7 │
│  CLI   │  │Local UI│  │  Auth  │  │ Admin  │  │Internet│  │Payments│  │Platform│
│   ✅   │  │   ✅   │  │   ⬜   │  │   ⬜   │  │   ⬜   │  │   ⬜   │  │   ⬜   │
└────────┘  └────────┘  └────────┘  └────────┘  └────────┘  └────────┘  └────────┘
```

**Key insight from PRD §1.1:**
> "Phases 1–6 as a learning loop: They are used to evaluate the full internet stack and deployment mechanisms. Phases 5 and 6 may be iterated until the team has a clear, cost-effective and time-efficient way to implement Phase 7."

**Translation:** You'll deploy multiple times before reaching final production.

---

## Phase-by-Phase Deployment Steps

### Phase 3: Authentication & Accounts (LOCAL)

**Goal:** Add user login, per-user job scoping
**Deployment:** Still local development
**Timeline:** 3-4 weeks

#### Technical Changes

1. **Database Migration: SQLite → PostgreSQL**
   ```bash
   # Why: SQLite is not recommended for production web apps
   # - No concurrent writes (job queue will break)
   # - No user/role management features
   # - PRD §5.15 requires PostgreSQL

   # Setup local PostgreSQL
   docker-compose up -d postgres

   # Migration tasks:
   # - Export existing jobs from SQLite
   # - Create PostgreSQL schema with Alembic
   # - Import jobs, assign to "system" user
   ```

2. **Add Redis for Sessions/Queue**
   ```bash
   # Why: Shared state for multi-instance deployment later
   # - Session storage (if using server-side sessions)
   # - Job queue (replace in-memory queue)
   # - Rate limiting

   docker-compose up -d redis
   ```

3. **Implement Auth (fastapi-users)**
   ```python
   # Backend changes:
   # - Add users table
   # - Add auth endpoints (/auth/register, /auth/login, etc.)
   # - Protect job endpoints (require user_id)
   # - Scope jobs to current user

   # Frontend changes:
   # - Add login/register pages
   # - AuthContext + protected routes
   # - Update API calls to include auth
   ```

4. **Update Docker Compose**
   ```yaml
   # docker-compose.yml (local dev)
   services:
     postgres:
       image: postgres:16
       environment:
         POSTGRES_PASSWORD: dev
       ports:
         - "5432:5432"
       volumes:
         - postgres_data:/var/lib/postgresql/data

     redis:
       image: redis:7-alpine
       ports:
         - "6379:6379"

     api:
       build: ./backend
       environment:
         DATABASE_URL: postgresql://postgres:dev@postgres:5432/transcript
         REDIS_URL: redis://redis:6379/0
       depends_on:
         - postgres
         - redis

   volumes:
     postgres_data:
   ```

#### Deliverables
- [ ] PostgreSQL running locally
- [ ] Redis running locally
- [ ] Users can register/login
- [ ] Jobs scoped to authenticated user
- [ ] All Phase 2 features still work

**Deployment type:** Local only (no internet access required)

---

### Phase 4: Admin Panel (LOCAL)

**Goal:** Admin UI for user management
**Deployment:** Still local development
**Timeline:** 2-3 weeks

#### Technical Changes

1. **Database Schema**
   ```sql
   -- Add role to users table
   ALTER TABLE users ADD COLUMN role VARCHAR(50) DEFAULT 'user';
   -- 'user' | 'admin' | 'support'

   -- Admin action log
   CREATE TABLE admin_actions (
       id UUID PRIMARY KEY,
       admin_user_id UUID REFERENCES users(id),
       action VARCHAR(100),  -- 'suspend_user', 'grant_credits', etc.
       target_user_id UUID REFERENCES users(id),
       details JSONB,
       created_at TIMESTAMP DEFAULT NOW()
   );
   ```

2. **Admin Endpoints**
   ```python
   # Backend: app/api/routes/admin.py
   @router.get("/admin/users", dependencies=[Depends(require_admin)])
   async def list_users(skip: int = 0, limit: int = 50):
       # List all users with filters

   @router.post("/admin/users/{user_id}/suspend")
   async def suspend_user(user_id: UUID, admin: User = Depends(current_admin)):
       # Change user status, log action
   ```

3. **Admin UI**
   ```typescript
   // Frontend: src/pages/Admin/
   // - UserList.tsx (table with search/filters)
   // - UserDetail.tsx (view usage, manage credits)
   // - AdminRoute.tsx (protected route for admins only)
   ```

#### Deliverables
- [ ] Admin role in database
- [ ] Admin-only routes protected
- [ ] User management UI (list, search, suspend)
- [ ] View per-user usage stats
- [ ] Admin action logging

**Deployment type:** Local only

---

### Phase 5: Internet Deployment (STAGING)

**Goal:** Make the app accessible on the internet
**Deployment:** **First real deployment** (staging environment)
**Timeline:** 2-4 weeks

#### Critical Decision Point

**Choose your deployment strategy:**

| Option | Complexity | Cost | Best For |
|--------|------------|------|----------|
| **A. VPS (DigitalOcean, Hetzner)** | Low | $20-60/mo | Learning, iteration |
| **B. PaaS (Render, Railway, Fly.io)** | Very Low | $20-100/mo | Fast MVP |
| **C. Coolify (self-hosted PaaS)** | Medium | $20+/mo | Phase 7 preview |
| **D. AWS/GCP (manual)** | High | $50-200/mo | Enterprise |

**PRD guidance (§1.1):**
> "Phases 5 and 6 may be iterated (repeated or refined) until the team has a clear, cost-effective and time-efficient way to implement Phase 7."

**Recommendation:** Start with **Option B (PaaS)** for Phase 5, then **Option C (Coolify)** for Phase 7.

#### Option A: VPS Deployment (DigitalOcean/Hetzner)

**Setup Steps:**

1. **Provision Server**
   ```bash
   # Example: Hetzner CPX31 (4 vCPU, 8GB RAM, 160GB SSD)
   # Cost: ~€15/month (~$17/month)

   # Create server via dashboard
   # OS: Ubuntu 24.04 LTS
   # Add SSH key
   ```

2. **Initial Server Setup**
   ```bash
   # SSH into server
   ssh root@your-server-ip

   # Update system
   apt update && apt upgrade -y

   # Install Docker + Docker Compose
   curl -fsSL https://get.docker.com -o get-docker.sh
   sh get-docker.sh

   # Install dependencies
   apt install -y git nginx certbot python3-certbot-nginx

   # Create non-root user
   adduser deploy
   usermod -aG sudo,docker deploy

   # Configure firewall
   ufw allow 22    # SSH
   ufw allow 80    # HTTP
   ufw allow 443   # HTTPS
   ufw enable
   ```

3. **Clone Repo & Configure**
   ```bash
   # As deploy user
   su - deploy
   git clone https://github.com/yourusername/rethla-extract.git
   cd rethla-extract

   # Create production .env
   cp backend/.env.example backend/.env.production
   # Edit with production values:
   # - DATABASE_URL
   # - SECRET_KEY (generate with: openssl rand -base64 32)
   # - REDIS_URL
   # - HF_TOKEN
   ```

4. **Docker Compose for Production**
   ```yaml
   # docker-compose.production.yml
   version: '3.8'

   services:
     postgres:
       image: postgres:16
       environment:
         POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
         POSTGRES_DB: transcript_prod
       volumes:
         - postgres_data:/var/lib/postgresql/data
       restart: unless-stopped
       networks:
         - backend

     redis:
       image: redis:7-alpine
       restart: unless-stopped
       networks:
         - backend

     api:
       build:
         context: ./backend
         dockerfile: Dockerfile.production
       environment:
         DATABASE_URL: postgresql://postgres:${POSTGRES_PASSWORD}@postgres:5432/transcript_prod
         REDIS_URL: redis://redis:6379/0
         SECRET_KEY: ${SECRET_KEY}
         HF_TOKEN: ${HF_TOKEN}
       depends_on:
         - postgres
         - redis
       restart: unless-stopped
       networks:
         - backend
       ports:
         - "127.0.0.1:8000:8000"  # Only expose to localhost (nginx proxy)

     worker:
       build:
         context: ./backend
         dockerfile: Dockerfile.worker
       environment:
         DATABASE_URL: postgresql://postgres:${POSTGRES_PASSWORD}@postgres:5432/transcript_prod
         REDIS_URL: redis://redis:6379/0
         HF_TOKEN: ${HF_TOKEN}
       depends_on:
         - postgres
         - redis
       restart: unless-stopped
       networks:
         - backend
       volumes:
         - /tmp/transcripts:/tmp/transcripts
       # GPU support (if available):
       # deploy:
       #   resources:
       #     reservations:
       #       devices:
       #         - driver: nvidia
       #           count: 1
       #           capabilities: [gpu]

     frontend:
       build:
         context: ./frontend
         dockerfile: Dockerfile
         args:
           VITE_API_URL: https://api.yourdomain.com
       restart: unless-stopped
       networks:
         - backend
       ports:
         - "127.0.0.1:3000:80"  # nginx serves static files

   networks:
     backend:

   volumes:
     postgres_data:
   ```

5. **Build & Deploy**
   ```bash
   # Build and start services
   docker-compose -f docker-compose.production.yml up -d --build

   # Run migrations
   docker-compose -f docker-compose.production.yml exec api alembic upgrade head

   # Create first admin user
   docker-compose -f docker-compose.production.yml exec api python -m app.create_admin
   ```

6. **Nginx Reverse Proxy**
   ```nginx
   # /etc/nginx/sites-available/transcript-app

   # API server
   upstream api_backend {
       server 127.0.0.1:8000;
   }

   # Frontend server
   upstream frontend_backend {
       server 127.0.0.1:3000;
   }

   # Redirect HTTP to HTTPS
   server {
       listen 80;
       server_name yourdomain.com www.yourdomain.com;
       return 301 https://$server_name$request_uri;
   }

   # HTTPS server
   server {
       listen 443 ssl http2;
       server_name yourdomain.com www.yourdomain.com;

       # SSL certificates (will be added by certbot)
       ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
       ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;

       # Security headers
       add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
       add_header X-Frame-Options "SAMEORIGIN" always;
       add_header X-Content-Type-Options "nosniff" always;
       add_header X-XSS-Protection "1; mode=block" always;

       # API endpoints
       location /api/ {
           proxy_pass http://api_backend;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection "upgrade";
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;

           # Increase timeout for long transcription jobs
           proxy_read_timeout 600s;
           proxy_connect_timeout 600s;
           proxy_send_timeout 600s;

           # Increase upload size for audio files
           client_max_body_size 500M;
       }

       # Frontend (SPA)
       location / {
           proxy_pass http://frontend_backend;
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;

           # SPA fallback for client-side routing
           try_files $uri $uri/ /index.html;
       }

       # Health check endpoint (no auth)
       location /api/health {
           proxy_pass http://api_backend;
           access_log off;
       }
   }

   # Enable the site
   # ln -s /etc/nginx/sites-available/transcript-app /etc/nginx/sites-enabled/
   # nginx -t
   # systemctl reload nginx
   ```

7. **SSL Certificate (Let's Encrypt)**
   ```bash
   # Install certbot (already done in step 2)

   # Get certificate
   sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com

   # Auto-renewal is configured by default (systemd timer)
   # Test renewal:
   sudo certbot renew --dry-run
   ```

8. **DNS Configuration**
   ```
   # Add A records at your DNS provider:
   A     yourdomain.com       → your-server-ip
   A     www.yourdomain.com   → your-server-ip

   # Optional: API subdomain
   A     api.yourdomain.com   → your-server-ip
   ```

9. **Monitoring & Logs**
   ```bash
   # View logs
   docker-compose -f docker-compose.production.yml logs -f api
   docker-compose -f docker-compose.production.yml logs -f worker

   # System monitoring
   htop  # CPU/RAM
   df -h  # Disk usage

   # Set up log rotation
   # /etc/docker/daemon.json
   {
     "log-driver": "json-file",
     "log-opts": {
       "max-size": "10m",
       "max-file": "3"
     }
   }

   # Restart Docker daemon
   systemctl restart docker
   ```

#### Option B: PaaS Deployment (Render/Railway/Fly.io)

**Why PaaS for Phase 5:**
- ✅ Fastest time to deployment (hours vs days)
- ✅ Automatic SSL certificates
- ✅ Git-based deployments (push to deploy)
- ✅ Managed PostgreSQL + Redis
- ✅ Built-in monitoring
- ✅ Good for iteration (PRD Phase 5-6 learning loop)

**Render.com Example:**

1. **Create Render Account**
   - Sign up at render.com
   - Connect GitHub repo

2. **Create Services**
   ```yaml
   # render.yaml (infrastructure as code)
   services:
     # FastAPI Backend
     - type: web
       name: transcript-api
       env: python
       buildCommand: "cd backend && pip install -r requirements.txt"
       startCommand: "cd backend && uvicorn app.main:app --host 0.0.0.0 --port $PORT"
       envVars:
         - key: DATABASE_URL
           fromDatabase:
             name: transcript-db
             property: connectionString
         - key: REDIS_URL
           fromDatabase:
             name: transcript-redis
             property: connectionString
         - key: SECRET_KEY
           generateValue: true
         - key: HF_TOKEN
           sync: false  # Add manually in dashboard
       healthCheckPath: /api/health

     # Worker (transcription)
     - type: worker
       name: transcript-worker
       env: python
       buildCommand: "cd backend && pip install -r requirements.txt"
       startCommand: "cd backend && python -m app.worker"
       envVars:
         - key: DATABASE_URL
           fromDatabase:
             name: transcript-db
             property: connectionString
         - key: REDIS_URL
           fromDatabase:
             name: transcript-redis
             property: connectionString
         - key: HF_TOKEN
           sync: false

     # Frontend (static site)
     - type: web
       name: transcript-frontend
       env: static
       buildCommand: "cd frontend && npm install && npm run build"
       staticPublishPath: ./frontend/dist
       routes:
         - type: rewrite
           source: /*
           destination: /index.html  # SPA fallback

   databases:
     - name: transcript-db
       databaseName: transcript_prod
       plan: starter  # $7/month, 1GB

     - name: transcript-redis
       plan: starter  # Free tier
   ```

3. **Deploy**
   ```bash
   # Push render.yaml to repo
   git add render.yaml
   git commit -m "Add Render deployment config"
   git push origin main

   # In Render dashboard:
   # 1. New → Blueprint
   # 2. Select your repo
   # 3. Apply (creates all services)

   # Services auto-deploy on git push
   ```

4. **Custom Domain**
   ```
   # In Render dashboard:
   # 1. Go to frontend service → Settings
   # 2. Add custom domain: yourdomain.com
   # 3. Add DNS records (Render provides instructions)
   # 4. SSL is automatic (Let's Encrypt)
   ```

**Cost (Render.com):**
- PostgreSQL: $7/month (Starter)
- Redis: Free tier (1GB)
- API (web service): $7/month (Starter)
- Worker: $7/month (Starter)
- Frontend: Free (static site)
- **Total: ~$21/month**

**Limitations:**
- No GPU for transcription (CPU only) → slower
- For GPU: upgrade to $100+/month instance, or use VPS

#### Option C: Coolify (Preview of Phase 7)

**Why Coolify:**
- ✅ Self-hosted PaaS (like Render, but on your VPS)
- ✅ Aligns with PRD §5.15 platform vision
- ✅ Git-based deployments
- ✅ Manage multiple apps from one dashboard
- ✅ Open source, no vendor lock-in

**Setup:**

1. **Install Coolify on VPS**
   ```bash
   # Fresh Ubuntu 24.04 server
   ssh root@your-server-ip

   # Run Coolify installer
   curl -fsSL https://cdn.coollabs.io/coolify/install.sh | bash

   # Access dashboard: http://your-server-ip:8000
   # Complete setup wizard
   ```

2. **Add Application**
   ```
   Dashboard → New Resource → Application
   - Source: GitHub (connect your repo)
   - Build Pack: Dockerfile (we'll add these)
   - Environment: Production
   ```

3. **Add Dockerfiles**
   ```dockerfile
   # backend/Dockerfile
   FROM python:3.11-slim

   WORKDIR /app

   # Install system dependencies
   RUN apt-get update && apt-get install -y \
       ffmpeg \
       && rm -rf /var/lib/apt/lists/*

   # Copy requirements and install
   COPY requirements.txt .
   RUN pip install --no-cache-dir -r requirements.txt

   # Copy application code
   COPY . .

   # Expose port
   EXPOSE 8000

   # Start server
   CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
   ```

   ```dockerfile
   # frontend/Dockerfile
   FROM node:20-alpine AS builder

   WORKDIR /app
   COPY package*.json ./
   RUN npm ci

   COPY . .
   RUN npm run build

   FROM nginx:alpine
   COPY --from=builder /app/dist /usr/share/nginx/html
   COPY nginx.conf /etc/nginx/conf.d/default.conf

   EXPOSE 80
   CMD ["nginx", "-g", "daemon off;"]
   ```

4. **Deploy**
   - Coolify auto-detects Dockerfile
   - Set environment variables in dashboard
   - Click "Deploy"
   - SSL automatic via Let's Encrypt

**Cost:**
- VPS (Hetzner CPX31): ~$17/month
- Coolify: Free (open source)
- **Total: ~$17/month**

#### Deliverables (Phase 5)
- [ ] App accessible via HTTPS domain
- [ ] Users can register/login from internet
- [ ] Jobs run and complete successfully
- [ ] Database persists across deploys
- [ ] Logs and monitoring set up
- [ ] Backup strategy documented

**Deployment type:** Staging (public internet, test domain)

---

### Phase 6: Payments (STAGING)

**Goal:** Integrate billing (Stripe)
**Deployment:** Staging environment (from Phase 5)
**Timeline:** 3-4 weeks

#### Technical Changes

1. **Stripe Setup**
   ```bash
   # Create Stripe account (stripe.com)
   # Get test API keys (pk_test_..., sk_test_...)

   # Add to environment
   STRIPE_PUBLIC_KEY=pk_test_xxx
   STRIPE_SECRET_KEY=sk_test_xxx
   STRIPE_WEBHOOK_SECRET=whsec_xxx
   ```

2. **Backend: Stripe Integration**
   ```python
   # backend/requirements.txt
   stripe==10.0.0

   # app/api/routes/billing.py
   import stripe

   @router.post("/billing/create-checkout-session")
   async def create_checkout_session(user: User = Depends(current_user)):
       # Create Stripe Checkout session
       # Return session URL for frontend redirect

   @router.post("/billing/webhook")
   async def stripe_webhook(request: Request):
       # Handle Stripe events (payment success, failure)
       # Update user credits/subscription in database
   ```

3. **Database Schema**
   ```sql
   -- Add to users table
   ALTER TABLE users ADD COLUMN stripe_customer_id VARCHAR(255);
   ALTER TABLE users ADD COLUMN credits_remaining INTEGER DEFAULT 0;

   -- Payment records
   CREATE TABLE payments (
       id UUID PRIMARY KEY,
       user_id UUID REFERENCES users(id),
       stripe_payment_intent_id VARCHAR(255),
       amount_cents INTEGER,
       currency VARCHAR(3) DEFAULT 'usd',
       credits_purchased INTEGER,
       status VARCHAR(50),
       created_at TIMESTAMP DEFAULT NOW()
   );

   -- Usage tracking (for billing)
   ALTER TABLE extraction_runs ADD COLUMN credits_used INTEGER DEFAULT 1;
   ```

4. **Frontend: Payment UI**
   ```typescript
   // src/pages/Billing/
   // - Plans.tsx (pricing table)
   // - Checkout.tsx (Stripe Checkout redirect)
   // - PaymentHistory.tsx (user's payment records)

   // src/components/CreditsRemaining.tsx
   // Show user's remaining credits in header
   ```

5. **Pricing Model Decision**
   ```
   PRD §5.12 options:
   A. Per transcript: $1/transcript
   B. Per minute: $0.10/minute
   C. Subscription: $20/month for 50 transcripts

   Choose one for Phase 6 MVP
   ```

6. **Webhook Setup**
   ```bash
   # Stripe CLI for local testing
   stripe listen --forward-to localhost:8000/api/billing/webhook

   # Production webhook (in Stripe dashboard)
   Endpoint URL: https://yourdomain.com/api/billing/webhook
   Events: payment_intent.succeeded, payment_intent.failed
   ```

7. **Testing Payment Flow**
   ```bash
   # Use Stripe test cards
   # Success: 4242 4242 4242 4242
   # Decline: 4000 0000 0000 0002

   # Test webhook locally:
   stripe trigger payment_intent.succeeded
   ```

#### Deliverables
- [ ] Stripe account created (test mode)
- [ ] Users can purchase credits/subscription
- [ ] Jobs deduct credits on completion
- [ ] Users blocked when credits = 0
- [ ] Payment history visible to users
- [ ] Webhooks handle payment events
- [ ] Admin can grant free credits (Phase 4)

**Deployment type:** Staging (Stripe test mode)

---

### Phase 7: App Platform Deployment (PRODUCTION)

**Goal:** Deploy on shared self-hosting platform (PRD §5.15)
**Deployment:** Production environment
**Timeline:** 4-6 weeks

#### Platform Requirements (from PRD §5.15)

```
Component Checklist:
✅ Edge/TLS: Cloudflare or Bunny CDN
✅ Load balancer: Traefik or Caddy
✅ Orchestration: Coolify
✅ Frontend: React + Vite (static assets)
✅ Backend API: FastAPI (health check: /api/health)
✅ Auth: Shared auth service (or fastapi-users as shared service)
✅ Payments: Stripe (production keys)
✅ PostgreSQL: Shared or dedicated instance
✅ Redis: Shared or dedicated instance
✅ Object storage: MinIO (S3-compatible)
✅ Workers: Async transcription with GPU
✅ Observability: Prometheus + Grafana + Loki
✅ CI/CD: GitHub Actions
```

#### Step 1: Infrastructure Setup

**Option A: Single VPS with Coolify** (small scale)
```
Server specs:
- CPU: 8 cores (for transcription)
- RAM: 32GB (WhisperX models + jobs)
- GPU: NVIDIA T4 or better (optional but recommended)
- Storage: 500GB SSD
- Cost: ~$100-200/month (Hetzner, OVH)

Install:
1. Coolify (orchestration)
2. Traefik (load balancer)
3. PostgreSQL (database)
4. Redis (queue)
5. MinIO (object storage)
6. Prometheus + Grafana (monitoring)
```

**Option B: Multi-Server** (larger scale)
```
Server 1: App Server (8 vCPU, 16GB RAM)
- Coolify
- Traefik
- Frontend
- API (2 instances)

Server 2: Database Server (4 vCPU, 16GB RAM)
- PostgreSQL (with replication)
- Redis (with persistence)

Server 3: Worker Server (8 vCPU, 32GB RAM, GPU)
- Transcription workers (4 instances)

Server 4: Storage Server (4 vCPU, 8GB RAM, 1TB SSD)
- MinIO (object storage)

Load balancer (Cloudflare or dedicated):
- Points to Server 1 (Traefik)

Total cost: ~$300-500/month
```

#### Step 2: Shared Services Setup

**2.1 PostgreSQL with Multi-App Support**
```sql
-- Database per app pattern
CREATE DATABASE transcript_prod;
CREATE DATABASE other_app_prod;

-- Shared tables (if using shared auth)
CREATE DATABASE platform_auth;
\c platform_auth

CREATE TABLE users (
    id UUID PRIMARY KEY,
    email VARCHAR(255) UNIQUE,
    password_hash VARCHAR(255),
    -- Standard fields
);

CREATE TABLE app_permissions (
    user_id UUID REFERENCES users(id),
    app_id VARCHAR(50),  -- 'transcript', 'other_app'
    role VARCHAR(50),
    PRIMARY KEY (user_id, app_id)
);
```

**2.2 MinIO (Object Storage)**
```bash
# Install MinIO
docker run -d \
  --name minio \
  -p 9000:9000 \
  -p 9001:9001 \
  -e MINIO_ROOT_USER=admin \
  -e MINIO_ROOT_PASSWORD=securepassword \
  -v /mnt/minio-data:/data \
  minio/minio server /data --console-address ":9001"

# Create bucket for transcripts
mc alias set myminio http://localhost:9000 admin securepassword
mc mb myminio/transcripts
mc policy set download myminio/transcripts  # Public read
```

**Update app to use MinIO:**
```python
# app/storage.py
import boto3
from botocore.client import Config

s3_client = boto3.client(
    's3',
    endpoint_url='https://minio.yourdomain.com',
    aws_access_key_id=settings.MINIO_ACCESS_KEY,
    aws_secret_access_key=settings.MINIO_SECRET_KEY,
    config=Config(signature_version='s3v4')
)

def upload_transcript(file_path: Path, job_id: str):
    key = f"transcripts/{job_id}/{file_path.name}"
    s3_client.upload_file(str(file_path), 'transcripts', key)
    return f"https://minio.yourdomain.com/transcripts/{key}"
```

**2.3 Observability (Grafana + Loki)**
```yaml
# docker-compose.monitoring.yml
services:
  prometheus:
    image: prom/prometheus:latest
    volumes:
      - ./prometheus.yml:/etc/prometheus/prometheus.yml
      - prometheus_data:/prometheus
    ports:
      - "9090:9090"

  grafana:
    image: grafana/grafana:latest
    environment:
      GF_SECURITY_ADMIN_PASSWORD: admin
    volumes:
      - grafana_data:/var/lib/grafana
    ports:
      - "3001:3000"

  loki:
    image: grafana/loki:latest
    ports:
      - "3100:3100"

  promtail:
    image: grafana/promtail:latest
    volumes:
      - /var/log:/var/log
      - ./promtail.yml:/etc/promtail/promtail.yml
```

**Add metrics to FastAPI:**
```python
# app/main.py
from prometheus_fastapi_instrumentator import Instrumentator

app = FastAPI()

# Instrument app with Prometheus metrics
Instrumentator().instrument(app).expose(app)

# Metrics available at /metrics
# - http_requests_total
# - http_request_duration_seconds
# - http_requests_in_progress
```

#### Step 3: CI/CD Pipeline (GitHub Actions)

```yaml
# .github/workflows/deploy.yml
name: Deploy to Production

on:
  push:
    branches: [main]
  workflow_dispatch:

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Set up Python
        uses: actions/setup-python@v5
        with:
          python-version: '3.11'

      - name: Install dependencies
        run: |
          cd backend
          pip install -r requirements.txt
          pip install pytest

      - name: Run tests
        run: |
          cd backend
          pytest tests/

      - name: Lint
        run: |
          cd backend
          pip install ruff
          ruff check .

  build-and-push:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v3

      - name: Login to Docker Hub
        uses: docker/login-action@v3
        with:
          username: ${{ secrets.DOCKER_USERNAME }}
          password: ${{ secrets.DOCKER_PASSWORD }}

      - name: Build and push API
        uses: docker/build-push-action@v5
        with:
          context: ./backend
          push: true
          tags: |
            yourorg/transcript-api:latest
            yourorg/transcript-api:${{ github.sha }}

      - name: Build and push Worker
        uses: docker/build-push-action@v5
        with:
          context: ./backend
          file: ./backend/Dockerfile.worker
          push: true
          tags: |
            yourorg/transcript-worker:latest
            yourorg/transcript-worker:${{ github.sha }}

      - name: Build and push Frontend
        uses: docker/build-push-action@v5
        with:
          context: ./frontend
          push: true
          tags: |
            yourorg/transcript-frontend:latest
            yourorg/transcript-frontend:${{ github.sha }}

  deploy:
    needs: build-and-push
    runs-on: ubuntu-latest
    steps:
      - name: Deploy to Coolify
        run: |
          # Trigger Coolify webhook to pull new images
          curl -X POST ${{ secrets.COOLIFY_WEBHOOK_URL }}

      - name: Run migrations
        uses: appleboy/ssh-action@v1.0.0
        with:
          host: ${{ secrets.SSH_HOST }}
          username: ${{ secrets.SSH_USERNAME }}
          key: ${{ secrets.SSH_PRIVATE_KEY }}
          script: |
            cd /opt/transcript-app
            docker-compose exec api alembic upgrade head

      - name: Smoke test
        run: |
          sleep 10
          curl -f https://yourdomain.com/api/health || exit 1
```

#### Step 4: Production Checklist

**Security:**
- [ ] HTTPS enforced (Cloudflare/Let's Encrypt)
- [ ] Secrets in environment (not in code)
- [ ] Database backups automated (daily)
- [ ] Rate limiting enabled
- [ ] CORS configured correctly
- [ ] Security headers set (Nginx/Traefik)

**Performance:**
- [ ] CDN for static assets (Cloudflare/Bunny)
- [ ] Database indexes on user_id, created_at, etc.
- [ ] Redis caching for sessions
- [ ] Worker autoscaling (based on queue depth)

**Monitoring:**
- [ ] Prometheus scraping API metrics
- [ ] Grafana dashboards created
- [ ] Loki collecting logs
- [ ] Alerts configured (PagerDuty/email)
  - API errors > 10/min
  - Worker queue > 100 jobs
  - Disk usage > 80%
  - Database connections > 90%

**Stripe (Production):**
- [ ] Switch to live API keys (sk_live_...)
- [ ] Update webhook URL (production domain)
- [ ] Test live payment flow
- [ ] Configure Stripe Tax (if applicable)

**Documentation:**
- [ ] Deployment runbook
- [ ] Incident response plan
- [ ] Backup/restore procedures
- [ ] Rollback procedure

#### Deliverables (Phase 7)
- [ ] Production domain (yourdomain.com)
- [ ] All services running on platform
- [ ] Stripe live mode enabled
- [ ] Monitoring dashboards live
- [ ] CI/CD pipeline deploying automatically
- [ ] Backups running daily
- [ ] Launch! 🚀

**Deployment type:** Production (real users, real payments)

---

## Summary: The Full Journey

### Timeline Overview

| Phase | Duration | Environment | Key Milestone |
|-------|----------|-------------|---------------|
| Phase 1 | ✅ Done | Local | CLI working |
| Phase 2 | ✅ Done | Local | UI working |
| **Phase 3** | **3-4 weeks** | **Local** | **Auth working** |
| Phase 4 | 2-3 weeks | Local | Admin panel |
| **Phase 5** | **2-4 weeks** | **Staging** | **First deploy** |
| Phase 6 | 3-4 weeks | Staging | Payments working |
| **Phase 7** | **4-6 weeks** | **Production** | **Launch** |
| **Total** | **~18-24 weeks** | | **~4-6 months** |

### Cost Breakdown

**Development (Phases 3-4):**
- Local only: $0/month

**Staging (Phases 5-6):**
- PaaS (Render): ~$21/month
- VPS (Hetzner): ~$17/month
- Coolify on VPS: ~$17/month

**Production (Phase 7):**
- Single VPS: $100-200/month
- Multi-server: $300-500/month

**Engineering time (at $150/hr):**
- Phase 3: 160 hours = $24,000
- Phase 4: 120 hours = $18,000
- Phase 5: 100 hours = $15,000
- Phase 6: 120 hours = $18,000
- Phase 7: 200 hours = $30,000
- **Total: 700 hours = $105,000**

### Risk Mitigation

**Phase 5-6 as Learning Loop (PRD strategy):**
- Deploy to staging multiple times
- Try different hosting options (PaaS → VPS → Coolify)
- Validate costs before committing to Phase 7
- Iterate on CI/CD pipeline

**Example iteration:**
```
First try: Render (Phase 5a) → Learn PaaS patterns
Second try: VPS manual (Phase 5b) → Learn server management
Third try: Coolify (Phase 5c) → Preview Phase 7
Fourth try: Add CI/CD (Phase 5d) → Automate deployment
→ Now confident for Phase 7 production
```

---

## Next Steps: Starting Phase 3

**Week 1-2: Backend Auth**
1. Add PostgreSQL + Redis to docker-compose
2. Install fastapi-users
3. Create database schema (Alembic migrations)
4. Implement auth endpoints
5. Test with Postman/curl

**Week 3-4: Frontend Auth**
6. Create AuthContext
7. Build login/register pages
8. Add protected routes
9. Update job creation to scope to user
10. Test full flow

**Week 5: Polish**
11. Localize auth UI (EN/ES)
12. Write tests
13. Documentation

Would you like me to:
1. **Create detailed Phase 3 implementation tasks**
2. **Set up the PostgreSQL + Redis docker-compose**
3. **Start implementing fastapi-users**
4. **Create the CI/CD pipeline template**

---

**Document status:** Complete
**Last updated:** 2026-05-15
