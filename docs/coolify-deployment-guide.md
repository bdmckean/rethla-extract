# Coolify Deployment Guide

**Version:** 1.0
**Last updated:** 2026-05-28
**Audience:** Development teams with production deployment experience
**Prerequisites:** VPS access, Docker knowledge, basic networking/DNS

---

## Overview

This guide documents deploying **Rethlasoft Extract** to a self-hosted environment using **Coolify** on a VPS (Hetzner, DigitalOcean, etc.). This path is recommended for teams building a **multi-app platform** (see PRD §1.2).

**Why Coolify:**
- Git-based deployments (push to deploy)
- Docker/Docker Compose native
- Web dashboard for management
- Automatic SSL (Let's Encrypt)
- Shared infrastructure for multiple apps
- Open source, no vendor lock-in

---

## Table of Contents

1. [Infrastructure Setup](#1-infrastructure-setup)
2. [Install Coolify](#2-install-coolify)
3. [Prepare Application](#3-prepare-application)
4. [Deploy to Coolify](#4-deploy-to-coolify)
5. [Configure Services](#5-configure-services)
6. [DNS and SSL](#6-dns-and-ssl)
7. [Monitoring and Logs](#7-monitoring-and-logs)
8. [CI/CD Integration](#8-cicd-integration)
9. [Scaling and Optimization](#9-scaling-and-optimization)
10. [Troubleshooting](#10-troubleshooting)

---

## 1. Infrastructure Setup

### 1.1 Server Requirements

**Minimum specifications:**
- **CPU**: 4 cores (for transcription workload)
- **RAM**: 8GB (16GB recommended for multiple apps)
- **Storage**: 100GB SSD (200GB+ for production with media storage)
- **OS**: Ubuntu 22.04 or 24.04 LTS
- **Network**: Public IPv4, 1Gbps bandwidth

**Recommended providers:**
- **Hetzner Cloud**: CPX31 (4 vCPU, 8GB RAM, €15/mo)
- **DigitalOcean**: Basic Droplet (4 vCPU, 8GB RAM, $48/mo)
- **Vultr**: High Frequency (4 vCPU, 8GB RAM, $48/mo)

**GPU considerations** (for faster transcription):
- Hetzner dedicated servers with NVIDIA GPUs (~€100+/mo)
- AWS/GCP GPU instances (significantly more expensive)
- Start with CPU-only, upgrade if transcription speed becomes bottleneck

### 1.2 Provision Server

#### Hetzner Example

```bash
# 1. Create server via Hetzner Cloud Console (console.hetzner.cloud)
#    - Select Ubuntu 24.04
#    - Add your SSH key
#    - Choose CPX31 or larger
#    - Select datacenter (Nuremberg/Helsinki recommended for EU)

# 2. Note the server IP address (e.g., 192.0.2.10)

# 3. SSH into server
ssh root@192.0.2.10

# 4. Update system
apt update && apt upgrade -y

# 5. Set hostname
hostnamectl set-hostname rethla-platform

# 6. Configure firewall
ufw allow 22/tcp    # SSH
ufw allow 80/tcp    # HTTP
ufw allow 443/tcp   # HTTPS
ufw allow 8000/tcp  # Coolify dashboard (temporary, remove after setup)
ufw enable
```

### 1.3 Initial Server Hardening (Optional but Recommended)

```bash
# Create non-root user (optional, Coolify works with root)
adduser deploy
usermod -aG sudo deploy
mkdir -p /home/deploy/.ssh
cp /root/.ssh/authorized_keys /home/deploy/.ssh/
chown -R deploy:deploy /home/deploy/.ssh

# Disable password authentication (SSH key only)
sed -i 's/PasswordAuthentication yes/PasswordAuthentication no/' /etc/ssh/sshd_config
systemctl restart sshd

# Set up automatic security updates
apt install -y unattended-upgrades
dpkg-reconfigure -plow unattended-upgrades
```

---

## 2. Install Coolify

### 2.1 Run Coolify Installer

```bash
# SSH into server as root (or deploy user with sudo)
ssh root@192.0.2.10

# Run official Coolify installation script
curl -fsSL https://cdn.coollabs.io/coolify/install.sh | bash

# Installation takes 3-5 minutes
# Script will:
# - Install Docker
# - Install Docker Compose
# - Set up Coolify containers
# - Configure networking
# - Generate SSL for dashboard (self-signed initially)
```

**Installation output:**
```
✅ Docker installed
✅ Coolify containers started
✅ Dashboard available at: http://192.0.2.10:8000

Initial credentials:
Email: (you'll set this on first login)
```

### 2.2 Access Coolify Dashboard

```bash
# Open in browser
http://192.0.2.10:8000

# First-time setup wizard:
# 1. Create admin account (email + password)
# 2. Configure server settings
# 3. Add SSH key if deploying from private repos
```

**Security note:** After initial setup, configure a domain for the Coolify dashboard and remove port 8000 from firewall:
```bash
# After dashboard domain is configured with SSL
ufw delete allow 8000/tcp
```

### 2.3 Configure Coolify Settings

**Dashboard → Settings → Server**

```yaml
Server Name: rethla-platform
IP Address: 192.0.2.10
Swarm Mode: Disabled (use Docker Compose mode)
```

**Dashboard → Settings → Email** (optional, for alerts)
```yaml
SMTP Host: smtp.sendgrid.net
SMTP Port: 587
SMTP User: apikey
SMTP Password: [your SendGrid API key]
From Address: alerts@yourdomain.com
```

---

## 3. Prepare Application

### 3.1 Create Production Dockerfiles

#### Backend Dockerfile

Create `backend/Dockerfile.production`:

```dockerfile
FROM python:3.11-slim

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y \
    ffmpeg \
    git \
    && rm -rf /var/lib/apt/lists/*

# Copy and install Python dependencies
COPY pyproject.toml uv.lock ./
RUN pip install --no-cache-dir uv && \
    uv sync --frozen

# Copy application code
COPY . .

# Expose port
EXPOSE 8000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s --retries=3 \
    CMD curl -f http://localhost:8000/api/health || exit 1

# Start server
CMD [".venv/bin/uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

#### Worker Dockerfile

Create `backend/Dockerfile.worker`:

```dockerfile
FROM python:3.11-slim

WORKDIR /app

# Install system dependencies including CUDA support (optional)
RUN apt-get update && apt-get install -y \
    ffmpeg \
    git \
    && rm -rf /var/lib/apt/lists/*

# Copy and install Python dependencies
COPY pyproject.toml uv.lock ./
RUN pip install --no-cache-dir uv && \
    uv sync --frozen

# Copy application code
COPY . .

# Create cache directory for models
RUN mkdir -p /app/.cache

# Start worker
CMD [".venv/bin/python", "-m", "app.worker"]
```

#### Frontend Dockerfile

Create `frontend/Dockerfile`:

```dockerfile
# Build stage
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./
RUN npm ci

# Copy source and build
COPY . .
ARG VITE_API_URL
ENV VITE_API_URL=${VITE_API_URL}
RUN npm run build

# Production stage
FROM nginx:alpine

# Copy built files
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Expose port
EXPOSE 80

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
    CMD wget --quiet --tries=1 --spider http://localhost/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
```

#### Nginx Configuration

Create `frontend/nginx.conf`:

```nginx
server {
    listen 80;
    server_name _;
    root /usr/share/nginx/html;
    index index.html;

    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;

    # Gzip compression
    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml application/xml+rss text/javascript;

    # Cache static assets
    location ~* \.(js|css|png|jpg|jpeg|gif|svg|ico|woff|woff2|ttf|eot)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # SPA fallback
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Proxy API requests (if using same domain)
    location /api/ {
        proxy_pass http://api:8000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Increase timeouts for long transcription jobs
        proxy_read_timeout 600s;
        proxy_connect_timeout 600s;
        proxy_send_timeout 600s;

        # Increase upload size for audio files
        client_max_body_size 500M;
    }
}
```

### 3.2 Create Docker Compose Configuration

Create `docker-compose.production.yml`:

```yaml
version: '3.8'

services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: ${POSTGRES_USER:-transcript}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB:-transcript_prod}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER:-transcript}"]
      interval: 10s
      timeout: 5s
      retries: 5
    restart: unless-stopped
    networks:
      - app-network

  redis:
    image: redis:7-alpine
    command: redis-server --appendonly yes
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 3s
      retries: 5
    restart: unless-stopped
    networks:
      - app-network

  api:
    build:
      context: ./backend
      dockerfile: Dockerfile.production
    environment:
      DATABASE_URL: postgresql://${POSTGRES_USER:-transcript}:${POSTGRES_PASSWORD}@postgres:5432/${POSTGRES_DB:-transcript_prod}
      REDIS_URL: redis://redis:6379/0
      HF_TOKEN: ${HF_TOKEN}
      SECRET_KEY: ${SECRET_KEY}
      ADMIN_BOOTSTRAP_TOKEN: ${ADMIN_BOOTSTRAP_TOKEN}
      AUTH_SESSION_TTL_DAYS: ${AUTH_SESSION_TTL_DAYS:-14}
      AUTH_COOKIE_SECURE: ${AUTH_COOKIE_SECURE:-1}
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    restart: unless-stopped
    networks:
      - app-network
    ports:
      - "8000:8000"

  worker:
    build:
      context: ./backend
      dockerfile: Dockerfile.worker
    environment:
      DATABASE_URL: postgresql://${POSTGRES_USER:-transcript}:${POSTGRES_PASSWORD}@postgres:5432/${POSTGRES_DB:-transcript_prod}
      REDIS_URL: redis://redis:6379/0
      HF_TOKEN: ${HF_TOKEN}
    volumes:
      - worker_cache:/app/.cache
      - /tmp/transcripts:/tmp/transcripts
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    restart: unless-stopped
    networks:
      - app-network
    # Uncomment for GPU support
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
        VITE_API_URL: ${VITE_API_URL}
    restart: unless-stopped
    networks:
      - app-network
    ports:
      - "3000:80"

volumes:
  postgres_data:
  redis_data:
  worker_cache:

networks:
  app-network:
    driver: bridge
```

### 3.3 Create Environment Template

Create `.env.production.example`:

```bash
# Database
POSTGRES_USER=transcript
POSTGRES_PASSWORD=changeme_generate_secure_password
POSTGRES_DB=transcript_prod

# Redis (no password for local network)
REDIS_URL=redis://redis:6379/0

# API Configuration
SECRET_KEY=changeme_generate_with_openssl_rand_base64_32
ADMIN_BOOTSTRAP_TOKEN=changeme_generate_with_openssl_rand_base64_32

# Auth
AUTH_SESSION_TTL_DAYS=14
AUTH_COOKIE_SECURE=1

# Hugging Face (for diarization models)
HF_TOKEN=hf_your_token_here

# Frontend
VITE_API_URL=https://api.yourdomain.com
```

**Generate secure secrets:**
```bash
# Generate SECRET_KEY
openssl rand -base64 32

# Generate ADMIN_BOOTSTRAP_TOKEN
openssl rand -base64 32

# Generate POSTGRES_PASSWORD
openssl rand -base64 24
```

### 3.4 Commit and Push

```bash
git add backend/Dockerfile.production backend/Dockerfile.worker
git add frontend/Dockerfile frontend/nginx.conf
git add docker-compose.production.yml .env.production.example
git commit -m "Add production Docker configurations for Coolify deployment"
git push origin main
```

---

## 4. Deploy to Coolify

### 4.1 Create New Project

1. **Coolify Dashboard → Projects → New Project**
   - Project Name: `Rethlasoft Extract`
   - Description: `Speaker-diarized audio transcription`

### 4.2 Add Application

1. **Project → New Resource → Application**

2. **Source Configuration:**
   ```
   Source Type: Git Repository
   Repository URL: https://github.com/yourusername/rethla-extract
   Branch: main
   Build Pack: Docker Compose
   Docker Compose File: docker-compose.production.yml
   ```

3. **General Settings:**
   ```
   Name: rethla-extract
   Domains: transcript.yourdomain.com
   Port Mappings:
     - Frontend: 3000:80 → transcript.yourdomain.com
     - API: 8000:8000 → api.transcript.yourdomain.com (optional subdomain)
   ```

### 4.3 Configure Environment Variables

**Coolify Dashboard → Application → Environment Variables**

Add all variables from `.env.production.example`:

| Key | Value | Secret? |
|-----|-------|---------|
| `POSTGRES_PASSWORD` | `[generated password]` | ✅ |
| `SECRET_KEY` | `[generated secret]` | ✅ |
| `ADMIN_BOOTSTRAP_TOKEN` | `[generated token]` | ✅ |
| `HF_TOKEN` | `[your HF token]` | ✅ |
| `VITE_API_URL` | `https://api.yourdomain.com` | ❌ |
| `AUTH_COOKIE_SECURE` | `1` | ❌ |
| `AUTH_SESSION_TTL_DAYS` | `14` | ❌ |

**Mark secrets** by clicking the eye icon (they'll be encrypted at rest).

### 4.4 Configure Persistent Storage

**Coolify Dashboard → Application → Storages**

Add persistent volumes:

| Name | Path | Size | Description |
|------|------|------|-------------|
| `postgres-data` | `/var/lib/postgresql/data` | 20GB | Database storage |
| `redis-data` | `/data` | 1GB | Redis persistence |
| `worker-cache` | `/app/.cache` | 5GB | WhisperX model cache |

### 4.5 Deploy Application

```bash
# In Coolify Dashboard → Application
# Click "Deploy" button

# Coolify will:
# 1. Clone repository
# 2. Build Docker images
# 3. Start services via Docker Compose
# 4. Configure reverse proxy (Traefik)
# 5. Provision SSL certificate (Let's Encrypt)

# Monitor deployment logs in real-time
# Deployment takes 5-10 minutes (first build)
```

---

## 5. Configure Services

### 5.1 Run Database Migrations

```bash
# SSH into server
ssh root@192.0.2.10

# Get API container ID
docker ps | grep rethla-extract-api

# Run migrations
docker exec -it <api-container-id> .venv/bin/alembic upgrade head
```

### 5.2 Create First Admin User

```bash
# Using bootstrap token (recommended)
curl -X POST https://api.yourdomain.com/api/admin/bootstrap \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@yourdomain.com",
    "password": "SecurePassword123!",
    "full_name": "Admin User"
  }' \
  -H "Authorization: Bearer ${ADMIN_BOOTSTRAP_TOKEN}"

# Or via database directly (alternative)
docker exec -it <api-container-id> .venv/bin/python -m app.create_admin
```

### 5.3 Verify Services

```bash
# Check service health
curl https://api.yourdomain.com/api/health

# Expected response:
# {"status": "healthy", "database": "connected", "redis": "connected"}

# Check frontend
curl -I https://transcript.yourdomain.com
# Should return 200 OK

# Check worker logs
docker logs -f <worker-container-id>
# Should show: "Worker started, waiting for jobs..."
```

---

## 6. DNS and SSL

### 6.1 Configure DNS Records

Point your domain to the server:

```dns
# Add A records at your DNS provider (Cloudflare, Namecheap, etc.)

Type  Name         Value           TTL
A     transcript   192.0.2.10      Auto
A     api          192.0.2.10      Auto
```

**Wait for DNS propagation** (1-60 minutes):
```bash
# Check DNS resolution
dig transcript.yourdomain.com
dig api.yourdomain.com
```

### 6.2 SSL Certificate (Automatic via Coolify)

Coolify uses Traefik + Let's Encrypt for automatic SSL:

1. **Dashboard → Application → Domains**
   - Ensure domains are correctly configured
   - Check "Enable SSL" checkbox (should be default)

2. **Coolify will automatically:**
   - Request certificate from Let's Encrypt
   - Configure HTTPS redirects
   - Auto-renew certificates (every 60 days)

3. **Verify SSL:**
   ```bash
   curl -I https://transcript.yourdomain.com
   # Look for: strict-transport-security header

   # Check certificate
   openssl s_client -connect transcript.yourdomain.com:443 -servername transcript.yourdomain.com
   ```

### 6.3 Optional: Cloudflare CDN

For additional performance and DDoS protection:

1. **Add site to Cloudflare** (free plan works)
2. **Update nameservers** at your domain registrar to Cloudflare's
3. **Cloudflare Dashboard → DNS:**
   - Set A records (proxied = orange cloud)
   - `transcript` → `192.0.2.10` (proxied)
   - `api` → `192.0.2.10` (proxied)

4. **Cloudflare Dashboard → SSL/TLS:**
   - Mode: **Full (strict)**
   - Always Use HTTPS: **On**

5. **Cloudflare Dashboard → Speed:**
   - Auto Minify: **On** (HTML, CSS, JS)
   - Brotli: **On**

**Benefits:**
- Global CDN (faster for international users)
- Free DDoS protection
- Analytics
- Cache static assets

---

## 7. Monitoring and Logs

### 7.1 Coolify Built-in Monitoring

**Dashboard → Application → Metrics**
- CPU usage per service
- Memory usage
- Network I/O
- Disk usage

**Set up alerts:**
```
Dashboard → Application → Notifications
- Email: admin@yourdomain.com
- Alerts on:
  - High CPU (> 80%)
  - High memory (> 90%)
  - Container restart
  - Deployment failure
```

### 7.2 Application Logs

```bash
# Via Coolify Dashboard
Dashboard → Application → Logs
# Select service: api, worker, frontend, postgres, redis

# Via SSH
ssh root@192.0.2.10

# View API logs
docker logs -f --tail=100 <api-container-id>

# View worker logs
docker logs -f --tail=100 <worker-container-id>

# View all logs
docker-compose -f /path/to/docker-compose.production.yml logs -f
```

### 7.3 External Monitoring (Optional)

#### Option A: Prometheus + Grafana

```yaml
# Add to docker-compose.production.yml

  prometheus:
    image: prom/prometheus:latest
    volumes:
      - ./prometheus.yml:/etc/prometheus/prometheus.yml
      - prometheus_data:/prometheus
    ports:
      - "9090:9090"
    networks:
      - app-network

  grafana:
    image: grafana/grafana:latest
    environment:
      GF_SECURITY_ADMIN_PASSWORD: ${GRAFANA_PASSWORD}
    volumes:
      - grafana_data:/var/lib/grafana
    ports:
      - "3001:3000"
    networks:
      - app-network
```

Create `prometheus.yml`:
```yaml
global:
  scrape_interval: 15s

scrape_configs:
  - job_name: 'api'
    static_configs:
      - targets: ['api:8000']
```

#### Option B: Cloud Monitoring (BetterStack, Datadog, etc.)

**BetterStack example:**
```bash
# Install BetterStack agent
curl -s https://download.betterstack.com/bash | bash

# Configure log shipping
betterstack config --source-token YOUR_SOURCE_TOKEN

# Tail logs to BetterStack
docker logs -f <api-container-id> | betterstack
```

---

## 8. CI/CD Integration

### 8.1 Coolify Webhooks

Coolify provides webhook URLs for automatic deployments:

**Dashboard → Application → Settings → Webhooks**

Copy webhook URL:
```
https://coolify.yourdomain.com/webhooks/abc123...
```

### 8.2 GitHub Actions

Create `.github/workflows/deploy.yml`:

```yaml
name: Deploy to Coolify

on:
  push:
    branches: [main]
  workflow_dispatch:

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - name: Trigger Coolify Deployment
        run: |
          curl -X POST ${{ secrets.COOLIFY_WEBHOOK_URL }}

      - name: Wait for deployment
        run: sleep 60

      - name: Smoke test
        run: |
          curl -f https://api.yourdomain.com/api/health || exit 1
```

**Add secret to GitHub:**
```
Repository → Settings → Secrets and variables → Actions
Name: COOLIFY_WEBHOOK_URL
Value: https://coolify.yourdomain.com/webhooks/abc123...
```

### 8.3 Deployment Workflow

```bash
# Developer workflow
git checkout -b feature/new-feature
# ... make changes ...
git commit -m "Add new feature"
git push origin feature/new-feature

# Create pull request → review → merge to main

# On merge to main:
# 1. GitHub Actions triggers Coolify webhook
# 2. Coolify pulls latest code
# 3. Rebuilds Docker images
# 4. Rolling restart (zero downtime)
# 5. Health check passes
# 6. Deployment complete
```

---

## 9. Scaling and Optimization

### 9.1 Horizontal Scaling (Multiple API Instances)

Edit `docker-compose.production.yml`:

```yaml
services:
  api:
    # ... existing config ...
    deploy:
      replicas: 3  # Run 3 API instances
      restart_policy:
        condition: on-failure
```

Coolify's Traefik will automatically load balance across instances.

### 9.2 Worker Scaling (Multiple Workers)

```yaml
services:
  worker:
    # ... existing config ...
    deploy:
      replicas: 2  # Run 2 workers for parallel transcription
```

### 9.3 Resource Limits

```yaml
services:
  api:
    deploy:
      resources:
        limits:
          cpus: '2.0'
          memory: 2G
        reservations:
          cpus: '1.0'
          memory: 1G

  worker:
    deploy:
      resources:
        limits:
          cpus: '3.0'
          memory: 6G
        reservations:
          cpus: '2.0'
          memory: 4G
```

### 9.4 Database Optimization

```bash
# Connect to PostgreSQL
docker exec -it <postgres-container-id> psql -U transcript -d transcript_prod

-- Add indexes for common queries
CREATE INDEX idx_jobs_user_id ON extraction_jobs(user_id);
CREATE INDEX idx_jobs_created_at ON extraction_jobs(created_at DESC);
CREATE INDEX idx_jobs_status ON extraction_jobs(status);

-- Vacuum and analyze
VACUUM ANALYZE;
```

### 9.5 Redis Memory Optimization

Edit `docker-compose.production.yml`:

```yaml
services:
  redis:
    command: redis-server --appendonly yes --maxmemory 512mb --maxmemory-policy allkeys-lru
```

---

## 10. Troubleshooting

### 10.1 Deployment Fails

**Check build logs:**
```bash
# Coolify Dashboard → Application → Deployment Logs
# Look for build errors (missing dependencies, syntax errors)
```

**Common issues:**

1. **Missing environment variables**
   ```
   Error: DATABASE_URL not set
   Solution: Add in Coolify → Environment Variables
   ```

2. **Port conflicts**
   ```
   Error: Port 8000 already in use
   Solution: Change port mapping in Coolify dashboard
   ```

3. **Docker build context**
   ```
   Error: COPY failed: stat ... no such file or directory
   Solution: Check paths in Dockerfile match repo structure
   ```

### 10.2 SSL Certificate Issues

```bash
# Check Traefik logs
docker logs <traefik-container-id> | grep -i "certificate"

# Common issues:
# 1. DNS not propagated → Wait 1 hour
# 2. Rate limit exceeded → Use staging Let's Encrypt first
# 3. Firewall blocking port 80 → Ensure UFW allows HTTP
```

### 10.3 Database Connection Errors

```bash
# Test database connection
docker exec -it <api-container-id> bash
.venv/bin/python -c "from app.database import engine; print(engine.connect())"

# Check PostgreSQL is running
docker ps | grep postgres

# Check logs
docker logs <postgres-container-id>
```

### 10.4 Worker Not Processing Jobs

```bash
# Check worker logs
docker logs <worker-container-id>

# Common issues:
# 1. HF_TOKEN not set → Check environment variables
# 2. Model download failing → Check internet connectivity
# 3. Out of memory → Increase worker memory limits
# 4. Redis connection → Check REDIS_URL environment variable

# Test Redis connection
docker exec -it <worker-container-id> bash
.venv/bin/python -c "import redis; r=redis.from_url('redis://redis:6379/0'); print(r.ping())"
```

### 10.5 High Memory Usage

```bash
# Check memory usage by service
docker stats

# Kill and restart high-memory service
docker-compose -f docker-compose.production.yml restart worker

# Adjust resource limits (see §9.3)
```

### 10.6 Rollback Deployment

**Via Coolify Dashboard:**
```
Application → Deployments → [Select previous deployment] → Redeploy
```

**Via SSH:**
```bash
# Find previous image
docker images | grep rethla-extract

# Update docker-compose to use previous tag
docker-compose -f docker-compose.production.yml up -d --no-deps api
```

---

## Next Steps

After successful deployment:

1. **Set up backups** (see docs/backup-strategy.md - create if needed)
2. **Configure monitoring alerts** (§7.1)
3. **Test payment integration** (Phase 6 - Stripe)
4. **Load testing** to validate capacity
5. **Deploy app 2** using same Coolify instance (shared infrastructure)

---

## Additional Resources

- [Coolify Documentation](https://coolify.io/docs)
- [Docker Compose Reference](https://docs.docker.com/compose/)
- [Traefik Documentation](https://doc.traefik.io/traefik/)
- [Let's Encrypt Rate Limits](https://letsencrypt.org/docs/rate-limits/)
- [PostgreSQL Performance Tuning](https://wiki.postgresql.org/wiki/Performance_Optimization)

---

## Support

For deployment issues:
- Check [GitHub Issues](https://github.com/yourusername/rethla-extract/issues)
- Coolify Discord: https://discord.gg/coolify
- Project team: support@yourdomain.com
