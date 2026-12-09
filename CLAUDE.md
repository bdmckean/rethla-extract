# CLAUDE.md

Guidance for Claude Code in this repository.

## What this is
**RethlaExtract** (`rethla-extract`): speaker-labeled transcripts from audio. It deploys through **platform_v**, a separate repo that
runs the shared hosting, login, billing and deploys. App id: **`rethla_extract`**. Staging: `staging.rethlaextract.com`. Production:
`rethlaextract.com`.

**Hosted v1 is browser-only and free** (decided 2026-11-25 / 2026-11-30): transcription and diarization run in the user's browser, so the
audio never leaves their machine. Accounts are optional, like SchengenLog: without one the history of extractions lives in the browser's
local storage; signed in, it is stored per user (metadata only: file names, languages, dates, status, notes; never audio or transcripts)
through the platform data API (schema `rethla_extract`). The server-side parts of this repo (its own accounts, admin console, job queue,
local-folder routes, WhisperX worker) are **not** part of the hosted v1; a paid premium tier on our own compute comes later.

## The platform contract: read it first
Before changing anything that touches login, data, deploys, environment variables, Dockerfiles or the manifest, read
`../platform_v/docs/app-contract/README.md` (GitHub: `rethlasoft-platform/platform_v`, `docs/app-contract/`) and the sections it points to.
This app uses: `auth`, `data-api`, plus the always-on `deploy`, `testing`, `legal-privacy`. `platform.app.json` pins the contract version
it was built against (`"contract"`); if the contract's current version is newer, read its `CHANGELOG.md` and reconcile first.
Platform-side plan and status for this app: `../platform_v/docs/rethla-extract-onboarding-plan.md`.

## Rules
- **Never run platform commands** (`provision-*`, `deploy-*`, `grant-entitlement`, `verify-*`) from this repo. They act on live systems
  and some ignore their arguments. The platform session runs them.
- Work on a branch; run tests, lint and the capability checks locally; merge to `main` and push when verified. The platform builds from GitHub.
- Never put secrets, `.env` files or local databases in git or in an image.
- **Every entry screen offers both log in and sign up**, and the sign-in screens use `PlatformAuthForm` (SDK 0.6.0+).
- Keep `capabilities.json` true: any change to a screen or control updates it (and its tests) in the same change; never delete a capability,
  retire it with a date and a reason.
- Do not publish legal text; draft it for review (the platform keeps drafts in `rethlasoft_labs`).
- Anything the contract doesn't answer: add it under "Questions for platform" in a `PLATFORM_V_INTEGRATION_CHECKLIST.md` (create it if missing).

## Commands
See `README.md` and `backend/README.md` / `frontend/README.md` for install, dev, test and build commands.
