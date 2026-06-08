# Session Notes: Admin UI Development

**Date:** 2026-05-27
**Status:** Ready to build admin UI (Phase 4 frontend)

---

## Current State

### Completed Phases
✅ **Phase 1 - CLI**: WhisperX transcription pipeline working
✅ **Phase 2 - Local UI**: React app with job queue, progress tracking, localization (EN/ES)
✅ **Phase 3 - Auth & Accounts**: Backend complete with user registration, login, sessions
✅ **Phase 4 - Admin Panel**: **Backend complete** with all admin endpoints

### What We're Building Next
🚧 **Phase 4 - Admin Panel Frontend**: React UI for admin functionality

---

## What Was Just Reviewed

### Documentation Read
1. **docs/PRD.md** - Full product requirements (7-phase plan)
2. **docs/deployment-roadmap.md** - Complete Phase 1-7 deployment guide
3. **docs/phase-3-testing-guide.md** - Auth testing instructions
4. **docs/admin-testing-guide.md** - Admin API testing guide
5. **TESTING-ADMIN.md** - Quick start for testing admin features

### Code Analyzed
- **frontend/src/App.tsx** (1,623 lines):
  - Single-file React app (monolith pattern)
  - Already has auth UI (login/register)
  - Already has main transcription UI
  - Uses hash routing: `#app` for main app, no hash for home
  - Localization via `UI_STRINGS` object (EN/ES)
  - No admin UI built yet

### Backend Admin Endpoints Available
```
POST   /api/admin/bootstrap              Create first admin (token-protected)
GET    /api/admin/users                  List all users
POST   /api/admin/users                  Create new user (any role)
POST   /api/admin/users/{id}/role        Change user role (promote/demote)
GET    /api/admin/usage-summary          View all users' usage stats
```

### Uncommitted Changes
- `backend/.env.example` - Updated for PostgreSQL
- `backend/pyproject.toml` - Added psycopg dependency
- `backend/uv.lock` - Locked dependencies
- `TESTING-ADMIN.md` - New testing guide
- `docker-compose.yml` - PostgreSQL setup
- `docs/admin-testing-guide.md` - Comprehensive admin testing
- `docs/deployment-roadmap.md` - Full deployment guide
- `docs/phase-3-testing-guide.md` - Auth testing guide
- `test-admin-bootstrap.sh` - Setup script
- `test-admin-api.sh` - API test script

---

## Architecture Decisions to Make

### 1. Routing Strategy

**Current app structure:**
- Hash routing: `#app` = main app, `/` = home
- Single monolithic component in App.tsx
- No router library (react-router, etc.)

**Options for admin UI:**

**A. Add `#admin` hash route (simplest)**
```typescript
// Routes: / → home, #app → user app, #admin → admin panel
const route = window.location.hash === 'admin' ? 'admin'
  : window.location.hash === 'app' ? 'app'
  : 'home'
```
- ✅ Consistent with current pattern
- ✅ No new dependencies
- ✅ Fastest to implement
- ⚠️ Keeps monolith growing

**B. Install react-router**
```bash
npm install react-router-dom
```
- ✅ Professional routing
- ✅ Better code organization
- ✅ Easier to split files later
- ⚠️ Requires refactoring existing app
- ⚠️ More complex

**Recommendation:** Start with **Option A** (hash routing) since the existing app already uses this pattern. Can refactor to react-router later if needed.

### 2. File Structure

**Option A: Keep monolith (App.tsx)**
- Add admin view inline like HomeView
- ~2,000-2,500 lines total

**Option B: Split into files**
```
frontend/src/
├── App.tsx                 (main wrapper, routing)
├── views/
│   ├── HomeView.tsx
│   ├── AuthView.tsx
│   ├── UserAppView.tsx     (current extraction UI)
│   └── AdminView.tsx       (new admin panel)
└── components/
    ├── UserList.tsx
    ├── UsageStats.tsx
    └── ...
```

**Recommendation:** Start with **Option A** (monolith) for consistency, then refactor if it gets unwieldy.

---

## Admin UI Requirements (PRD §5.14)

### Must Have (MVP)
1. **User List**
   - Table showing: email, role, status, created_at
   - Search/filter by email

2. **User Actions**
   - Button to change role (promote user ↔ admin)
   - Visual indicator for current role

3. **Usage Dashboard**
   - Display usage summary for all users
   - Show: total runs, completed, failed, processing time per user

4. **Create User Form**
   - Email input
   - Password input
   - Role selector (user/admin)
   - Create button

5. **Access Control**
   - Only show admin UI to users with `role === 'admin'`
   - Show error if non-admin tries to access

6. **Localization**
   - Add admin strings to `UI_STRINGS` (EN/ES)
   - Reuse existing auth patterns

---

## Implementation Plan

### Step 1: Add Admin Route & Navigation (30 min)
```typescript
// In App.tsx

// Add to routing
type MainRoute = 'home' | 'app' | 'admin'

// Add nav button in header (only for admins)
{authUser?.role === 'admin' && (
  <button onClick={() => window.location.hash = 'admin'}>
    Admin
  </button>
)}
```

### Step 2: Create AdminView Component (1-2 hours)
```typescript
function AdminView({ t, user }: { t: UiCopy, user: AuthUser }) {
  const [users, setUsers] = useState<AdminUser[]>([])
  const [usageSummary, setUsageSummary] = useState<AdminUsageSummary[]>([])

  // Tabs: Users | Usage
  const [activeTab, setActiveTab] = useState<'users' | 'usage'>('users')

  return (
    <main className="admin-panel">
      {/* Tab navigation */}
      {/* Users tab: list + create */}
      {/* Usage tab: stats table */}
    </main>
  )
}
```

### Step 3: Add Localization Strings (30 min)
```typescript
// Add to UI_STRINGS.en and UI_STRINGS.es
const ADMIN_STRINGS_EN = {
  adminPanel: 'Admin Panel',
  users: 'Users',
  usage: 'Usage',
  createUser: 'Create User',
  email: 'Email',
  role: 'Role',
  status: 'Status',
  createdAt: 'Created',
  actions: 'Actions',
  promoteToAdmin: 'Promote to Admin',
  demoteToUser: 'Demote to User',
  totalRuns: 'Total Runs',
  completedRuns: 'Completed',
  failedRuns: 'Failed',
  processingTime: 'Processing Time',
  // ... etc
}
```

### Step 4: Build User List UI (1-2 hours)
- Fetch `/api/admin/users` on mount
- Table with columns: email, role, status, created_at, actions
- Role change button (calls `/api/admin/users/{id}/role`)
- Search filter (client-side for now)

### Step 5: Build Create User Form (1 hour)
- Modal or inline form
- Fields: email, password, role
- Calls `POST /api/admin/users`
- Refresh user list after creation

### Step 6: Build Usage Dashboard (1 hour)
- Fetch `/api/admin/usage-summary`
- Table showing per-user stats
- Sortable columns
- Summary row at top

### Step 7: Test & Polish (1 hour)
- Test role promotion/demotion
- Test user creation
- Test with non-admin user (should not see admin UI)
- Verify localization (EN/ES)

**Total estimated time:** 6-8 hours

---

## Testing Checklist

Before starting UI development:
- [ ] Run `./test-admin-bootstrap.sh` to verify PostgreSQL setup
- [ ] Run `./test-admin-api.sh` to test all admin endpoints
- [ ] Verify you can create admin user via bootstrap
- [ ] Verify backend is running (`http://localhost:8000/api/health`)

During UI development:
- [ ] Admin sees "Admin" button in header
- [ ] Non-admin does NOT see "Admin" button
- [ ] Admin can navigate to admin panel
- [ ] Admin sees list of all users
- [ ] Admin can promote user to admin
- [ ] Admin can demote admin to user
- [ ] Admin can create new users
- [ ] Admin can view usage summary
- [ ] All strings show in both EN and ES
- [ ] Non-admin redirected if they access #admin directly

---

## Key Files to Edit

1. **frontend/src/App.tsx**
   - Add `'admin'` to MainRoute type
   - Add AdminView component (inline)
   - Add admin nav button
   - Add admin strings to UI_STRINGS

2. **frontend/src/App.css**
   - Add styles for admin panel
   - Table styles
   - Tab navigation styles

---

## Commands to Start Development

```bash
# Terminal 1: Start PostgreSQL
cd /Users/brianmckean/work/repo/rethla-extract
docker-compose up -d

# Terminal 2: Start Backend
cd backend
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000

# Terminal 3: Start Frontend
cd frontend
npm run dev

# Browser
open http://localhost:5173/#admin
```

---

## Questions to Answer Tomorrow

1. **Do we want tabbed admin UI** (Users tab | Usage tab)?
   - **Recommendation:** Yes, cleaner separation

2. **Do we want search/filter on user list**?
   - **Recommendation:** Yes, client-side filter for MVP

3. **Do we want user detail modal** or inline editing?
   - **Recommendation:** Inline for simplicity

4. **Do we want confirmation dialogs** for role changes?
   - **Recommendation:** Yes, simple `window.confirm()` for MVP

5. **Should we add user suspension/deletion**?
   - **Recommendation:** Phase 5 - out of scope for now (PRD doesn't require it for MVP)

---

## Git Status (Uncommitted Work)

**Modified:**
- `backend/.env.example`
- `backend/pyproject.toml`
- `backend/uv.lock`

**Untracked:**
- `TESTING-ADMIN.md`
- `docker-compose.yml`
- `docs/admin-testing-guide.md`
- `docs/deployment-roadmap.md`
- `docs/phase-3-testing-guide.md`
- `test-admin-bootstrap.sh`
- `test-admin-api.sh`
- `SESSION-NOTES.md` (this file)

**Recommendation:** Commit documentation and PostgreSQL changes before starting UI work.

```bash
git add TESTING-ADMIN.md docker-compose.yml docs/ test-*.sh
git commit -m "docs: add Phase 3-4 testing guides and scripts"

git add backend/.env.example backend/pyproject.toml backend/uv.lock
git commit -m "feat: migrate from SQLite to PostgreSQL for production readiness"
```

---

## Next Session Startup

1. **Read this file** to recall context
2. **Decide on architecture** (hash routing vs react-router, monolith vs split files)
3. **Start backend and frontend** (commands above)
4. **Test admin API** with curl or test scripts to verify it works
5. **Begin Step 1** of implementation plan (add admin route)

---

## Reference Links

- PRD Phase 4: `docs/PRD.md` lines 23, 135-186
- Admin testing guide: `docs/admin-testing-guide.md`
- Existing auth UI pattern: `frontend/src/App.tsx` lines 1154-1194
- Localization strings: `frontend/src/App.tsx` lines 130-422

---

**Status:** Ready to code admin UI tomorrow

**Estimated completion:** 1 day of focused work
