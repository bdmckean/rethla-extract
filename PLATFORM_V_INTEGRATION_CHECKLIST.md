# Platform V integration checklist (rethla-extract)

Running list of what is done and what is left for platform integration. App session and platform session both read it. Last updated 2026-12-11.
Plan: `docs/first-deploy-plan.md`.

## Contract
- Pinned in `platform.app.json`: `"contract": {"version": "1", "uses": ["auth", "data-api"]}`.
- The contract lives at `../platform_v/docs/app-contract/README.md` (GitHub `rethlasoft-platform/platform_v`, `docs/app-contract/`).

## Status
Not deployed. Frontend rebuilt as the browser-only SPA (phase 1 done; tests, lint, build pass). Phase 4 done (`frontend/Dockerfile.prod`, `nginx.conf`; the image builds and serves client routes). Still missing: reviewed legal
text, a real staging sign-in check, a manual run of the engine in a WebGPU browser. See the plan.

## Questions for platform
Add an entry per question: what you expected, what you saw, what you need.

- **2026-12-11: SDK install during the Docker build. RESOLVED** by the contract (`auth.md`, `${platform.packages_token}`). The manifest passes
  `GITHUB_PACKAGES_TOKEN`, and `frontend/Dockerfile.prod` declares it as an `ARG`. Verified locally: the image builds, and its history, env and files
  hold no token. Note: Coolify also sets manifest env in the running container, so the nginx container holds the token; use a `read:packages` token.
- **2026-12-11: Is the data layer applied on staging?** Expected: `rethla_extract.extractions` and its policies on staging so sign-in history can
  be tested. Saw: the onboarding plan says built, not applied. Need: confirmation when `provision-data-postgres --staging` and `provision-gotrue
  --staging` have run, so the app can test cloud history.
- **2026-12-11: Response headers for WebGPU/WASM.** Expected: to know whether the browser engine needs COOP/COEP (cross-origin isolation) for
  threaded WASM. Need: whether `deploy-app` or the proxy sets or strips headers, or whether the app's own nginx may set them.
- **2026-12-11: Email on staging.** Per-app email is not built, so confirmation and reset emails will be SchengenLog-branded for this app. Need:
  confirmation that is acceptable for staging.
- **2026-12-11: `i18nKey` vs `nameKey`.** Already reported by schengen_calc; `testing.md` shows `i18nKey` but SDK 0.6.0 reads `nameKey`. We use
  `nameKey`.

- **2026-12-11: Account deletion.** Expected: a way for a signed-in user to delete their own account (contract `legal-privacy.md` requires one).
  Saw: no SDK method or endpoint. Interim: the History screen's "Delete my account" clears the user's history rows and opens a mail to
  support@rethlasoftlabs.com. Need: a self-service delete (SDK method), or confirmation that the mail request is acceptable for staging.
- **2026-12-11: Third-party CDNs at run time.** The browser engine (`frontend/public/engine/*.js`) imports `@huggingface/transformers` from
  cdn.jsdelivr.net and downloads model weights from Hugging Face. Audio is not sent; the draft privacy copy says the models come from third parties. Need: is that acceptable,
  or should the platform host the scripts and weights? Also whether a CSP is planned that would block it.

## Known app-side items
- **Browsers without a GPU.** First manual run (2026-12-13): Chrome 159 on an Apple M5 had "Use graphics acceleration when available" switched off
  (`chrome://gpu`: "GPU access is disabled in chrome://settings"), so WebGPU had no adapter. The app now detects this and says what to do; there is no
  CPU fallback in v1. Expect some users to hit it; the premium tier on our own compute is the later answer.
- `backend/` now requires Python 3.13 (relocked, tests pass). The backend is not part of hosted v1.
- `frontend/src/screens/Legal.tsx` holds **draft** Privacy and Terms copy for review; it is not final legal text.

## Platform-owned (do not do from this repo)
- Deploys and production tags, DNS and certificates, GoTrue redirect allow-list, data-API CORS and schemas, `verify-*` checks.
