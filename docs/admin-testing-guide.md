# Admin Functionality Testing Guide

**Status:** Ready to test
**Created:** 2026-05-15

---

## Admin Features Review

You've built a complete admin backend with these endpoints:

### 1. Bootstrap Admin (`POST /api/admin/bootstrap`)
- Creates the **first admin user** using a bootstrap token
- One-time setup endpoint
- Protected by `ADMIN_BOOTSTRAP_TOKEN` environment variable

### 2. List Users (`GET /api/admin/users`)
- Lists all users in the system
- Requires admin role
- Returns: id, email, role, status, created_at

### 3. Create User (`POST /api/admin/users`)
- Admin can create new users (with any role)
- Can create as "user" or "admin"
- Returns created user details

### 4. Change User Role (`POST /api/admin/users/{user_id}/role`)
- Promote user → admin
- Demote admin → user
- Requires admin role

### 5. Usage Summary (`GET /api/admin/usage-summary`)
- View all users' transcription usage
- Shows: total runs, completed, failed, elapsed time
- Sorted by most active users

---

## Setup: Create First Admin

### Option A: Bootstrap Endpoint (Recommended for Production)

This uses a secure token to create the first admin.

**Step 1: Set bootstrap token**
```bash
cd backend

# Edit .env and add:
# ADMIN_BOOTSTRAP_TOKEN=super-secret-bootstrap-token-change-me-12345
```

**Step 2: Restart backend**
```bash
# Stop backend (Ctrl+C)
# Start again
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

**Step 3: Create first admin**
```bash
curl -X POST http://localhost:8000/api/admin/bootstrap \
  -H "Content-Type: application/json" \
  -H "X-Admin-Bootstrap-Token: super-secret-bootstrap-token-change-me-12345" \
  -d '{
    "email": "admin@example.com",
    "password": "AdminPassword123!"
  }'

# Expected response:
# {
#   "id": "...",
#   "email": "admin@example.com",
#   "role": "admin"
# }
```

**Step 4: Try bootstrap again (should fail)**
```bash
# Same curl command as above
# Should return HTTP 409:
# {"detail": "Admin already exists; use admin APIs"}
```

### Option B: Direct Database (Quick for Testing)

If you already have a regular user, promote them to admin:

```bash
# Promote existing user to admin
docker exec -it rethla-extract-postgres psql -U transcript -d transcript_dev \
  -c "UPDATE users SET role = 'admin' WHERE email = 'test@example.com';"

# Should return: UPDATE 1
```

**Verify:**
```bash
docker exec -it rethla-extract-postgres psql -U transcript -d transcript_dev \
  -c "SELECT id, email, role FROM users WHERE role = 'admin';"

# Should show your admin user
```

---

## Testing Admin Endpoints

### Test 1: Login as Admin

```bash
# Login to get session cookie
curl -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -c admin-cookies.txt \
  -d '{
    "email": "admin@example.com",
    "password": "AdminPassword123!"
  }'

# Should return:
# {
#   "id": "...",
#   "email": "admin@example.com",
#   "role": "admin",
#   "status": "active"
# }
```

### Test 2: List All Users

```bash
curl http://localhost:8000/api/admin/users \
  -b admin-cookies.txt

# Expected response:
# {
#   "items": [
#     {
#       "id": "...",
#       "email": "admin@example.com",
#       "role": "admin",
#       "status": "active",
#       "created_at": "2026-05-15T10:00:00"
#     },
#     {
#       "id": "...",
#       "email": "test@example.com",
#       "role": "user",
#       "status": "active",
#       "created_at": "2026-05-15T09:00:00"
#     }
#   ]
# }
```

### Test 3: Create New User as Admin

```bash
# Create a regular user
curl -X POST http://localhost:8000/api/admin/users \
  -b admin-cookies.txt \
  -H "Content-Type: application/json" \
  -d '{
    "email": "newuser@example.com",
    "password": "UserPassword123!",
    "role": "user"
  }'

# Should return:
# {
#   "id": "...",
#   "email": "newuser@example.com",
#   "role": "user",
#   "status": "active",
#   "created_at": "..."
# }
```

**Create another admin:**
```bash
curl -X POST http://localhost:8000/api/admin/users \
  -b admin-cookies.txt \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin2@example.com",
    "password": "Admin2Password123!",
    "role": "admin"
  }'

# Should create second admin
```

**Try duplicate email (should fail):**
```bash
curl -X POST http://localhost:8000/api/admin/users \
  -b admin-cookies.txt \
  -H "Content-Type: application/json" \
  -d '{
    "email": "newuser@example.com",
    "password": "Different123!"
  }'

# Should return HTTP 409:
# {"detail": "User already exists"}
```

### Test 4: Change User Role

**Get user ID first:**
```bash
# List users and note the ID of the user you want to promote
curl http://localhost:8000/api/admin/users -b admin-cookies.txt | jq '.items[] | select(.email=="newuser@example.com") | .id'

# Copy the ID, e.g., "abc-123-def"
```

**Promote user to admin:**
```bash
USER_ID="abc-123-def"  # Replace with actual ID

curl -X POST http://localhost:8000/api/admin/users/$USER_ID/role \
  -b admin-cookies.txt \
  -H "Content-Type: application/json" \
  -d '{"role": "admin"}'

# Should return:
# {
#   "id": "abc-123-def",
#   "email": "newuser@example.com",
#   "role": "admin",  ← Changed!
#   "status": "active",
#   "created_at": "..."
# }
```

**Demote back to user:**
```bash
curl -X POST http://localhost:8000/api/admin/users/$USER_ID/role \
  -b admin-cookies.txt \
  -H "Content-Type: application/json" \
  -d '{"role": "user"}'

# Should change role back to "user"
```

**Try invalid role (should fail):**
```bash
curl -X POST http://localhost:8000/api/admin/users/$USER_ID/role \
  -b admin-cookies.txt \
  -H "Content-Type: application/json" \
  -d '{"role": "superadmin"}'

# Should return HTTP 400:
# {"detail": "role must be user or admin"}
```

### Test 5: Usage Summary

First, create some jobs to get usage data:

```bash
# Login as regular user
curl -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -c user-cookies.txt \
  -d '{"email":"test@example.com","password":"TestPassword123!"}'

# Create a few jobs (with actual audio files if you have them)
mkdir -p /tmp/transcripts

for i in {1..3}; do
  curl -X POST http://localhost:8000/api/jobs/ \
    -b user-cookies.txt \
    -F "file=@/path/to/audio.m4a" \
    -F "output_dir=/tmp/transcripts"
done
```

**Now view usage summary as admin:**
```bash
curl http://localhost:8000/api/admin/usage-summary \
  -b admin-cookies.txt

# Expected response:
# {
#   "items": [
#     {
#       "user_id": "...",
#       "email": "test@example.com",
#       "total_runs": 3,
#       "completed_runs": 1,
#       "failed_runs": 0,
#       "total_elapsed_sec": 45.2
#     },
#     {
#       "user_id": "...",
#       "email": "newuser@example.com",
#       "total_runs": 0,
#       "completed_runs": 0,
#       "failed_runs": 0,
#       "total_elapsed_sec": 0.0
#     }
#   ]
# }
```

### Test 6: Access Control (Non-Admin Cannot Access)

**Login as regular user:**
```bash
curl -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -c user-cookies.txt \
  -d '{"email":"test@example.com","password":"TestPassword123!"}'
```

**Try to access admin endpoints (should fail):**
```bash
# Try to list users
curl http://localhost:8000/api/admin/users -b user-cookies.txt

# Should return HTTP 403:
# {"detail": "Admin role required"}

# Try to create user
curl -X POST http://localhost:8000/api/admin/users \
  -b user-cookies.txt \
  -H "Content-Type: application/json" \
  -d '{"email":"hacker@example.com","password":"Hack123!"}'

# Should return HTTP 403:
# {"detail": "Admin role required"}

# Try to view usage summary
curl http://localhost:8000/api/admin/usage-summary -b user-cookies.txt

# Should return HTTP 403:
# {"detail": "Admin role required"}
```

**Try without authentication (should fail):**
```bash
curl http://localhost:8000/api/admin/users

# Should return HTTP 401:
# {"detail": "Not authenticated"}
```

---

## Testing with Swagger UI

FastAPI provides automatic API documentation:

1. **Open Swagger UI:**
   - http://localhost:8000/docs

2. **Authorize:**
   - Click "Authorize" button (top right)
   - Login as admin to get session cookie

3. **Test endpoints:**
   - Expand `/api/admin/users` → GET
   - Click "Try it out" → "Execute"
   - See all users

4. **Test each endpoint** listed under "admin" tag

---

## Database Verification

After running admin operations, verify in the database:

```bash
# View all users
docker exec -it rethla-extract-postgres psql -U transcript -d transcript_dev \
  -c "SELECT id, email, role, status, created_at FROM users ORDER BY created_at DESC;"

# Count users by role
docker exec -it rethla-extract-postgres psql -U transcript -d transcript_dev \
  -c "SELECT role, COUNT(*) FROM users GROUP BY role;"

# Expected:
#  role  | count
# -------+-------
#  admin |     2
#  user  |     3

# View usage stats
docker exec -it rethla-extract-postgres psql -U transcript -d transcript_dev \
  -c "
    SELECT
      u.email,
      COUNT(er.id) as total_runs,
      SUM(CASE WHEN er.status = 'completed' THEN 1 ELSE 0 END) as completed
    FROM users u
    LEFT JOIN extraction_runs er ON er.user_id = u.id
    GROUP BY u.email
    ORDER BY total_runs DESC;
  "
```

---

## Complete Test Sequence

Run this full sequence to test all admin features:

```bash
#!/bin/bash
set -e

echo "=== Admin Testing Sequence ==="

# 1. Bootstrap first admin
echo -e "\n1. Creating first admin..."
curl -X POST http://localhost:8000/api/admin/bootstrap \
  -H "Content-Type: application/json" \
  -H "X-Admin-Bootstrap-Token: super-secret-bootstrap-token-change-me-12345" \
  -d '{"email":"admin@example.com","password":"AdminPassword123!"}' \
  | jq '.'

# 2. Login as admin
echo -e "\n2. Logging in as admin..."
curl -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -c admin-cookies.txt \
  -d '{"email":"admin@example.com","password":"AdminPassword123!"}' \
  | jq '.'

# 3. List users
echo -e "\n3. Listing all users..."
curl http://localhost:8000/api/admin/users -b admin-cookies.txt | jq '.'

# 4. Create new user
echo -e "\n4. Creating new user..."
curl -X POST http://localhost:8000/api/admin/users \
  -b admin-cookies.txt \
  -H "Content-Type: application/json" \
  -d '{"email":"testuser@example.com","password":"Test123!","role":"user"}' \
  | jq '.'

# 5. Get user ID
echo -e "\n5. Getting user ID..."
USER_ID=$(curl -s http://localhost:8000/api/admin/users -b admin-cookies.txt \
  | jq -r '.items[] | select(.email=="testuser@example.com") | .id')
echo "User ID: $USER_ID"

# 6. Promote to admin
echo -e "\n6. Promoting user to admin..."
curl -X POST http://localhost:8000/api/admin/users/$USER_ID/role \
  -b admin-cookies.txt \
  -H "Content-Type: application/json" \
  -d '{"role":"admin"}' \
  | jq '.'

# 7. View usage summary
echo -e "\n7. Viewing usage summary..."
curl http://localhost:8000/api/admin/usage-summary -b admin-cookies.txt | jq '.'

# 8. Test access control
echo -e "\n8. Testing access control (should fail)..."
curl -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -c user-cookies.txt \
  -d '{"email":"testuser@example.com","password":"Test123!"}' > /dev/null

curl http://localhost:8000/api/admin/users -b user-cookies.txt 2>&1 | head -1

echo -e "\n=== All tests complete! ==="
```

Save as `test-admin.sh`, make executable, and run:
```bash
chmod +x test-admin.sh
./test-admin.sh
```

---

## Admin Checklist

- [ ] Bootstrap creates first admin
- [ ] Bootstrap fails if admin already exists
- [ ] Admin can login
- [ ] Admin can list all users
- [ ] Admin can create new users (role: user)
- [ ] Admin can create new admins (role: admin)
- [ ] Admin cannot create duplicate emails
- [ ] Admin can promote user → admin
- [ ] Admin can demote admin → user
- [ ] Invalid roles are rejected
- [ ] Admin can view usage summary for all users
- [ ] Non-admin cannot access `/api/admin/*` endpoints (403)
- [ ] Unauthenticated requests to `/api/admin/*` fail (401)

---

## Common Issues

### Issue: Bootstrap fails with "ADMIN_BOOTSTRAP_TOKEN not configured"

**Cause:** .env doesn't have ADMIN_BOOTSTRAP_TOKEN

**Fix:**
```bash
cd backend
echo "ADMIN_BOOTSTRAP_TOKEN=your-secret-token-here" >> .env
# Restart backend
```

### Issue: "Admin role required" when logged in as admin

**Cause:** Session is from before user was promoted to admin

**Fix:**
```bash
# Logout and login again
curl -X POST http://localhost:8000/api/auth/logout -b admin-cookies.txt
curl -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -c admin-cookies.txt \
  -d '{"email":"admin@example.com","password":"AdminPassword123!"}'
```

### Issue: Usage summary shows 0 runs for all users

**Cause:** No jobs have been created yet, or user_id not set on extraction_runs

**Fix:**
```bash
# Create some jobs as a user first
# OR check database:
docker exec -it rethla-extract-postgres psql -U transcript -d transcript_dev \
  -c "SELECT user_id, COUNT(*) FROM extraction_runs GROUP BY user_id;"
```

---

## Next Steps

### Option 1: Build Admin UI (Phase 4)

Create a React admin panel:
- User management table
- Role change buttons
- Usage statistics dashboard
- Create user form

### Option 2: Continue Testing with curl

Keep using curl/Postman to test admin features until ready to build UI.

### Option 3: Deploy to Hetzner/Coolify (Phase 5)

Test admin functionality works in cloud environment.

---

## Security Notes

**Bootstrap Token:**
- The `ADMIN_BOOTSTRAP_TOKEN` is a **one-time setup secret**
- After first admin is created, this endpoint becomes locked
- In production, remove/rotate this token after setup

**Admin Access:**
- All `/api/admin/*` endpoints require admin role
- Session cookies are httpOnly (protected from XSS)
- Admin can promote/demote any user (including themselves)

**Password Security:**
- All passwords are hashed with scrypt (cost factor 2^14)
- Never logged or returned in API responses
- Minimum 8 characters enforced

---

**Document status:** Ready for testing
**Last updated:** 2026-05-15
