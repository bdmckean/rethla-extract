# Platform V integration checklist (rethla-extract)

Running list of what is done and what is left for platform integration. App session and platform session both read it. Last updated 2026-12-11.
Plan: `docs/first-deploy-plan.md`.

## Contract
- Pinned in `platform.app.json`: `"contract": {"version": "1", "uses": ["auth", "data-api"]}`.
- The contract lives at `../platform_v/docs/app-contract/README.md` (GitHub `rethlasoft-platform/platform_v`, `docs/app-contract/`).

## Status
Not deployed. Frontend rebuilt as the browser-only SPA (phase 1 done; tests, lint, build pass). Still missing: `frontend/Dockerfile.prod`
(named in `platform.app.json`), reviewed legal text, a real staging sign-in check. See the plan.

## Questions for platform
Add an entry per question: what you expected, what you saw, what you need.

- **2026-12-11: SDK install during the Docker build.** Expected: `npm ci` in `frontend/Dockerfile.prod` can fetch
  `@rethlasoft-platform/auth` 0.6.0. Saw: it is on GitHub Packages (`npm.pkg.github.com`) and needs `GITHUB_PACKAGES_TOKEN`; the manifest's
  `components[].env` has no documented way to pass a build secret. Need: how a `dockerfile` component receives that token at build time (a
  `${...}` reference, a Coolify build secret set by `deploy-app`, or a vendored tarball), and the token must not end up in an image layer.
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
- `backend/` now requires Python 3.13 (relocked, tests pass). The backend is not part of hosted v1.
- `frontend/src/screens/Legal.tsx` holds **draft** Privacy and Terms copy for review; it is not final legal text.

## Platform-owned (do not do from this repo)
- Deploys and production tags, DNS and certificates, GoTrue redirect allow-list, data-API CORS and schemas, `verify-*` checks.
