# Admin Testing Quick Start

## ✅ What's Already Done

- ✅ `.env` file created with bootstrap token
- ✅ Test scripts created and ready to run

## 🚀 Running the Admin Tests

### Step 1: Start Docker Desktop

**Do this first!**

1. Open **Docker Desktop** app on your Mac
2. Wait until it shows "Docker is running" (green icon in menu bar)

### Step 2: Run Bootstrap Script

This will:
- Start PostgreSQL
- Initialize database tables
- Verify your .env setup

```bash
cd /Users/brianmckean/work/repo/rethla-extract
./test-admin-bootstrap.sh
```

**Expected output:**
```
✓ Docker is running
✓ PostgreSQL is running
✓ Database initialized
✓ Bootstrap token is set

Next Steps:
1. Start the backend in a separate terminal
```

### Step 3: Start Backend (New Terminal)

Open a **new terminal window** and run:

```bash
cd /Users/brianmckean/work/repo/rethla-extract/backend
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

**Wait for:**
```
INFO:     Application startup complete.
INFO:     Uvicorn running on http://127.0.0.1:8000
```

### Step 4: Run API Tests (Original Terminal)

Go back to your first terminal and run:

```bash
cd /Users/brianmckean/work/repo/rethla-extract
./test-admin-api.sh
```

**This will test:**
1. ✓ Bootstrap first admin
2. ✓ Verify bootstrap lockout (can't create second admin via bootstrap)
3. ✓ Login as admin
4. ✓ List all users
5. ✓ Create new user
6. ✓ Promote user to admin
7. ✓ View usage summary
8. ✓ Access control

**Expected final output:**
```
All Tests Complete! 🎉

Admin credentials:
  Email: admin@example.com
  Password: AdminPassword123!
```

---

## 🎯 Manual Tests (Optional)

### Test via Swagger UI

1. Open: http://localhost:8000/docs
2. Find `/api/admin/bootstrap` endpoint
3. Click "Try it out"
4. Set header: `X-Admin-Bootstrap-Token: bootstrap-secret-token-abc123xyz789-change-in-production`
5. Set body:
   ```json
   {
     "email": "admin@example.com",
     "password": "AdminPassword123!"
   }
   ```
6. Click "Execute"
7. Should return admin user details

### Test via curl

```bash
# Bootstrap admin
curl -X POST http://localhost:8000/api/admin/bootstrap \
  -H "Content-Type: application/json" \
  -H "X-Admin-Bootstrap-Token: bootstrap-secret-token-abc123xyz789-change-in-production" \
  -d '{"email":"admin@example.com","password":"AdminPassword123!"}'

# Login
curl -X POST http://localhost:8000/api/auth/login \
  -c admin.txt \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"AdminPassword123!"}'

# List users (requires admin login)
curl http://localhost:8000/api/admin/users -b admin.txt

# View usage summary
curl http://localhost:8000/api/admin/usage-summary -b admin.txt
```

---

## 🔍 Verify in Database

```bash
# View all users
docker exec -it rethla-extract-postgres psql -U transcript -d transcript_dev \
  -c "SELECT id, email, role, status FROM users;"

# Count users by role
docker exec -it rethla-extract-postgres psql -U transcript -d transcript_dev \
  -c "SELECT role, COUNT(*) FROM users GROUP BY role;"
```

---

## ❓ Troubleshooting

### "Docker is not running"

**Fix:** Start Docker Desktop and wait for the green icon

### "Connection refused" to database

**Fix:**
```bash
docker-compose up -d postgres
docker-compose ps  # verify running
```

### "Backend is not running"

**Fix:** Make sure backend is running in a separate terminal:
```bash
cd backend
uv run uvicorn app.main:app --reload
```

### "Bootstrap token invalid"

**Fix:** Check `backend/.env` has:
```
ADMIN_BOOTSTRAP_TOKEN=bootstrap-secret-token-abc123xyz789-change-in-production
```

---

## 🧹 Cleanup

```bash
# Remove cookie files
rm -f admin-cookies.txt user-cookies.txt admin.txt

# Stop PostgreSQL
docker-compose down

# Reset database (WARNING: deletes all data)
docker-compose down -v
```

---

## 📚 Full Documentation

See detailed guides:
- **`docs/admin-testing-guide.md`** - Complete admin testing reference
- **`docs/phase-3-testing-guide.md`** - Phase 3 auth testing

---

## ✅ Success Checklist

After running tests, you should have:

- [x] PostgreSQL running
- [x] Admin user created (admin@example.com)
- [x] Regular user created (testuser@example.com)
- [x] User promoted to admin
- [x] Usage summary working
- [x] Access control verified

**Phase 3 & 4 Backend: COMPLETE! 🎉**

Next: Build admin UI or deploy to Hetzner/Coolify
