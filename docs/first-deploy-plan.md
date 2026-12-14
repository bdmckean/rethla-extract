# Plan: first staging deploy of rethla-extract (platform_v)

Written 2026-12-11. Branch: `platform-integration`.

**Goal:** `staging.rethlaextract.com` serves a static SPA with optional platform login and cloud history, and the platform's
`verify-staging-apps` passes for it. Hosted v1 is browser-only and free (see `CLAUDE.md`).

**Scope recommendation:** the first staging deploy ships the app shell, auth, history, legal pages and capability tests, with the existing
browser POC (`prototype/browser-poc`) as the extraction engine. Pipeline work (speaker merge, the ~16% diarization coverage gap, long-file
checkpoints) comes in a later release. *Open: owner to confirm.*

## Status

| Phase | State |
|---|---|
| 0 Housekeeping | done except the Python 3.14 decision |
| 1 Decouple the frontend from the backend | done 2026-12-11 (screens, auth routes, history, engine wrapper, legal draft pages); tests, lint and build pass |
| 2 Capability inventory (tests first) | done; tests red until phase 1 builds the screens |
| 3 Platform integration (SDK, auth, history, legal) | mostly built inside phase 1; remaining: real staging sign-in check, reviewed legal text |
| 4 Container and build | done 2026-12-11: image builds with the token as a build arg; nginx serves client routes; 26 MB |
| 5 Local verification | not started |
| 6 Platform handoff | not started |

## Phase 0: Housekeeping
- [x] Branch `platform-integration`.
- [x] `PLATFORM_V_INTEGRATION_CHECKLIST.md` created with initial questions for platform.
- [ ] Decide on the uncommitted `backend/pyproject.toml` bump to Python 3.14. `backend/uv.lock` still says `>=3.11`, so the two disagree. The
  backend is not part of hosted v1. Left uncommitted and out of this branch's commits until the owner decides.
- [x] Inventory of `frontend/src/App.tsx` (2,049 lines): `docs/app-tsx-inventory.md`.
- Findings so far:
  - `@rethlasoft-platform/auth` 0.6.0 is published on **GitHub Packages** (`npm.pkg.github.com`), so installs need `GITHUB_PACKAGES_TOKEN` and a
    `frontend/.npmrc` (see `schengen_calc/frontend/.npmrc`). A Docker build on Coolify needs that token too: question for platform.
  - Contract example uses `i18nKey`; SDK 0.6.0 `resolveControl` wants `nameKey` (flat dotted keys). Already reported by schengen_calc; use `nameKey`.

## Phase 1: Decouple the frontend from the backend
Do not patch `App.tsx`; split it (`screens/`, `history/`, `engine/`, `i18n/`). Delete `/api` calls, session cookies, `VITE_AUTH_DISABLED` and the
Vite `/api` proxy. EN/ES locale files from the start (capability checks run per language).

## Phase 2: Capability inventory first
Screens and states: welcome (signed out / in), login, register, callback, reset-password, extract (idle, running, done, error), history (empty,
local, cloud), terms, privacy, delete data. Write `frontend/capabilities.json` (template: `schengen_calc/frontend/capabilities.json`) and the
failing tests: control finder, removal ratchet, touch rule, element snapshots. Tests before the change that satisfies them.

## Phase 3: Platform integration
1. SDK `@rethlasoft-platform/auth` `^0.6.0` (range raised in `package.json`).
2. `PlatformAuthProvider` (`app: 'rethla_extract'`, `dataSchema: 'rethla_extract'`); routes `/auth/login`, `/auth/register`, `/auth/callback`,
   `/auth/reset-password` with `PlatformAuthForm`; every entry screen offers log in and sign up.
3. History interface with two implementations: `localStorage` (signed out) and `usePlatformCollection('extractions')` (signed in). Metadata only
   (file names, folder label, languages, dates, status, notes). Client-generated ids, one-time idempotent upload at first sign-in, export and delete.
4. Engine behind an `engine/` interface; WebGPU feature detection with a clear unsupported-browser message.
5. `/terms` and `/privacy` pages, footer with Terms, Privacy, Contact (support@rethlasoftlabs.com). Legal text is drafted for review, not published.
   No analytics without asking.

## Phase 4: Container and build
`frontend/Dockerfile.prod` (Node 24 build, nginx, SPA fallback, port 80, 200 at `/`), `nginx.conf`, `.dockerignore`. COOP/COEP headers only if
needed. Local `docker build` and run; load `/auth/callback` directly; check the image for secrets and `node_modules`.

## Phase 5: Local verification
`npm run lint`, `tsc -b`, capability tests, `npm run build`, manual run against staging GoTrue (needs the data layer applied: phase 6 step 2).

## Phase 6: Platform handoff (platform session runs these, not us)
1. Merge to `main` and push (Coolify builds from GitHub).
2. Apply the data layer to staging: `provision-gotrue --staging --recreate`, `provision-data-postgres --staging`, `provision-gotrue --staging`.
3. `deploy-app --dry-run`, then `deploy-app --environment staging` (moves DNS off the Porkbun parking records).
4. `verify-staging-apps` (`extract`, `users` sections); add `extract` checks if missing.
5. Owner signs in on staging and uses every capability once. That is "done".

## Not in the first deploy
Production (needs staging passing, legal review, `--confirm-production`); premium compute, billing, the country gate; per-app email; pipeline fixes.

## Risks
- SDK access in the Docker build (GitHub Packages token).
- WebGPU headers if `deploy-app` cannot set them (fallback: nginx in the image).
- The data layer is unapplied and untested live.
- Phase 1 size is the biggest unknown; the `App.tsx` inventory gives the estimate.
