# Phase 3: Local Testing Guide

**Status:** Ready to test
**Created:** 2026-05-15

---

## What's Already Built

Phase 3 is **95% complete**! Here's what you have:

**Backend:**
✅ User & UserSession models
✅ Auth endpoints (register, login, logout, /me)
✅ Secure password hashing (scrypt)
✅ Session management
✅ Jobs scoped to authenticated users
✅ Admin role checking

**Frontend:**
✅ Login/Register UI
✅ Auth state management
✅ Protected routes
✅ Localized strings (EN/ES)

**What Changed:**
- Switched from SQLite → PostgreSQL (ready to test)
- Added psycopg[binary] dependency

---

## Setup Steps (First Time)

### 1. Start PostgreSQL

```bash
# From repo root
cd /Users/brianmckean/work/repo/rethla-extract

# Start PostgreSQL container
docker-compose up -d

# Verify it's running
docker-compose ps
# Should show: rethla-extract-postgres   running   0.0.0.0:5432->5432/tcp

# Check logs (optional)
docker-compose logs postgres
```

### 2. Update Backend Environment

```bash
cd backend

# Copy example env if you haven't already
cp .env.example .env

# Edit .env
# Make sure DATABASE_URL is set to PostgreSQL:
# DATABASE_URL=postgresql://transcript:dev_password_change_in_prod@localhost:5432/transcript_dev

# Add your Hugging Face token for transcription:
# HF_TOKEN=hf_xxxxxxxxxxxxx
```

### 3. Install Dependencies

```bash
# Still in backend/
# This installs psycopg (PostgreSQL driver)
uv sync

# Verify psycopg is installed
uv pip list | grep psycopg
# Should show: psycopg     3.x.x
```

### 4. Initialize Database

```bash
# Still in backend/
# This creates the tables (users, user_sessions, extraction_runs)
uv run python -c "from app.db import init_db; init_db()"

# Verify tables were created
docker exec -it rethla-extract-postgres psql -U transcript -d transcript_dev -c "\dt"

# Should show:
#             List of relations
#  Schema |      Name        | Type  |   Owner
# --------+------------------+-------+------------
#  public | users            | table | transcript
#  public | user_sessions    | table | transcript
#  public | extraction_runs  | table | transcript
```

---

## Testing Phase 3

### Test 1: Start the Backend

```bash
# Terminal 1: Backend
cd backend
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000

# Should see:
# INFO:     Application startup complete.
# INFO:     Uvicorn running on http://127.0.0.1:8000 (Press CTRL+C to quit)

# Test health endpoint
curl http://localhost:8000/api/health
# Should return: {"status":"ok"}
```

### Test 2: Start the Frontend

```bash
# Terminal 2: Frontend
cd frontend
npm run dev

# Should see:
# VITE v5.x.x  ready in XXX ms
# ➜  Local:   http://localhost:5173/

# Open browser: http://localhost:5173
```

### Test 3: Register a New User

**Via UI:**
1. Open http://localhost:5173/#app
2. You should see "Sign in" page (auth required)
3. Click "Create account" button
4. Enter:
   - Email: `test@example.com`
   - Password: `TestPassword123!` (min 8 chars)
5. Click "Create account"
6. Should automatically log in and show main app

**Via curl:**
```bash
curl -X POST http://localhost:8000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"TestPassword123!"}'

# Should return:
# {"id":"...","email":"test@example.com","role":"user","status":"active"}
```

**Verify in database:**
```bash
docker exec -it rethla-extract-postgres psql -U transcript -d transcript_dev \
  -c "SELECT id, email, role, status FROM users;"

# Should show your new user
```

### Test 4: Login

**Via UI:**
1. If logged in, click "Sign out" in header
2. Enter your email and password
3. Click "Sign in"
4. Should show main app

**Via curl:**
```bash
curl -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -c cookies.txt \
  -d '{"email":"test@example.com","password":"TestPassword123!"}'

# Should return user info and set session cookie
```

### Test 5: Check Authenticated User

**Via UI:**
- After logging in, you should see:
  - "Signed in as `test@example.com`" in header
  - Main app UI (job creation form)

**Via curl:**
```bash
curl http://localhost:8000/api/auth/me -b cookies.txt

# Should return:
# {"id":"...","email":"test@example.com","role":"user","status":"active"}
```

### Test 6: Create a Job (Authenticated)

**Via UI:**
1. After logging in, you should see the extraction form
2. Select audio file (or skip if you don't have one for testing)
3. Enter output directory: `/tmp/transcripts`
4. Select locale: Español or English
5. Click "Start extraction"

**The job should:**
- Queue successfully
- Show in "Queued Jobs" section
- Start processing (if you have audio + HF_TOKEN)

**Via curl:**
```bash
# Create output directory
mkdir -p /tmp/transcripts

# Submit job (need an audio file)
curl -X POST http://localhost:8000/api/jobs/ \
  -b cookies.txt \
  -F "file=@/path/to/audio.m4a" \
  -F "output_dir=/tmp/transcripts" \
  -F "locale=es"

# Should return:
# {"job_id":"...","source_name":"audio.m4a"}
```

**Verify in database:**
```bash
docker exec -it rethla-extract-postgres psql -U transcript -d transcript_dev \
  -c "SELECT id, user_id, source_name, status FROM extraction_runs ORDER BY created_at DESC LIMIT 5;"

# Should show your job with user_id matching your user
```

### Test 7: User Isolation (Multi-User)

```bash
# Register second user
curl -X POST http://localhost:8000/api/auth/register \
  -H "Content-Type: application/json" \
  -c cookies_user2.txt \
  -d '{"email":"user2@example.com","password":"Password456!"}'

# Create job as user2
curl -X POST http://localhost:8000/api/jobs/ \
  -b cookies_user2.txt \
  -F "file=@/path/to/audio.m4a" \
  -F "output_dir=/tmp/transcripts"

# Get queue as user1
curl http://localhost:8000/api/jobs/queue -b cookies.txt

# Should only show user1's jobs, NOT user2's jobs
```

### Test 8: Logout

**Via UI:**
1. Click "Sign out" button in header
2. Should return to login page
3. Reload page → still shows login (session cleared)

**Via curl:**
```bash
curl -X POST http://localhost:8000/api/auth/logout -b cookies.txt

# Should return: {"status":"ok"}

# Try to access protected endpoint
curl http://localhost:8000/api/auth/me -b cookies.txt

# Should return 401: {"detail":"Invalid or expired session"}
```

### Test 9: Admin Role (Optional)

```bash
# Make your user an admin
docker exec -it rethla-extract-postgres psql -U transcript -d transcript_dev \
  -c "UPDATE users SET role = 'admin' WHERE email = 'test@example.com';"

# Login again (or use existing session)
curl -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -c cookies.txt \
  -d '{"email":"test@example.com","password":"TestPassword123!"}'

# Access admin endpoint (check if admin routes exist)
# You'll implement admin UI in Phase 4
```

---

## Verification Checklist

- [ ] PostgreSQL container running
- [ ] Backend starts without errors
- [ ] Frontend starts without errors
- [ ] Can register new user (UI + curl)
- [ ] Can login (UI + curl)
- [ ] Logged-in user sees main app
- [ ] Can create job as authenticated user
- [ ] Jobs are scoped to user (can't see other users' jobs)
- [ ] Can logout
- [ ] After logout, redirected to login page
- [ ] Session persists across browser refresh
- [ ] Database stores users, sessions, jobs correctly

---

## Common Issues

### Issue: "relation 'users' does not exist"

**Cause:** Database tables not created

**Fix:**
```bash
cd backend
uv run python -c "from app.db import init_db; init_db()"
```

### Issue: "psycopg module not found"

**Cause:** Dependencies not synced after adding psycopg

**Fix:**
```bash
cd backend
uv sync
```

### Issue: "connection refused" to PostgreSQL

**Cause:** PostgreSQL container not running

**Fix:**
```bash
cd /Users/brianmckean/work/repo/rethla-extract
docker-compose up -d
docker-compose ps  # verify running
```

### Issue: Still using SQLite

**Cause:** DATABASE_URL in .env still points to sqlite

**Fix:**
```bash
cd backend
cat .env  # check DATABASE_URL

# Should be:
# DATABASE_URL=postgresql://transcript:dev_password_change_in_prod@localhost:5432/transcript_dev

# If not, edit .env
```

### Issue: Login works but jobs fail

**Cause:** Job endpoints may not be passing user correctly

**Check:**
```bash
# Look at backend logs for errors
# Check that jobs.py has:
# user: CurrentUser = Depends(require_current_user)
```

---

## Daily Development Workflow

Once set up, this is your daily workflow:

```bash
# Terminal 1: Start PostgreSQL (if not running)
docker-compose up -d

# Terminal 2: Start Backend
cd backend
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000

# Terminal 3: Start Frontend
cd frontend
npm run dev

# Browser: http://localhost:5173/#app
```

**To stop:**
```bash
# Stop backend: Ctrl+C in Terminal 2
# Stop frontend: Ctrl+C in Terminal 3
# Stop PostgreSQL:
docker-compose down  # stops but keeps data
# OR
docker-compose down -v  # stops and deletes all data (fresh start)
```

---

## Next Steps

After Phase 3 testing:
- ✅ Phase 3 complete
- ⬜ Start Phase 4: Admin panel (user management UI)
- ⬜ Start Phase 5: Deploy to Hetzner + Coolify

---

## Database Management

### Reset Database (Fresh Start)

```bash
# Stop and remove containers + volumes
docker-compose down -v

# Start fresh
docker-compose up -d

# Reinitialize schema
cd backend
uv run python -c "from app.db import init_db; init_db()"
```

### Backup Database

```bash
# Dump to SQL file
docker exec rethla-extract-postgres pg_dump -U transcript transcript_dev > backup.sql

# Restore from SQL file
cat backup.sql | docker exec -i rethla-extract-postgres psql -U transcript -d transcript_dev
```

### View Database Content

```bash
# Connect to database
docker exec -it rethla-extract-postgres psql -U transcript -d transcript_dev

# In psql:
\dt                    # List tables
SELECT * FROM users;   # View users
SELECT * FROM user_sessions;  # View sessions
SELECT * FROM extraction_runs;  # View jobs
\q                     # Quit
```

---

**Document status:** Ready for testing
**Last updated:** 2026-05-15
