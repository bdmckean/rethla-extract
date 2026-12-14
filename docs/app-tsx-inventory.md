# `frontend/src/App.tsx` inventory (Phase 0, 2026-12-11)

`App.tsx` is 2,049 lines in one file, plus `App.css` (512 lines). It is the old **server-backed** UI. Everything below is what it does today and
what happens to it in the hosted v1 (browser-only, platform login, platform-data history).

| Area (lines) | What it does | Backend calls | Fate |
|---|---|---|---|
| Session snapshot, client session id (9-50) | remembers output folder and a client id in `sessionStorage` | none | delete (folder path is server concept) |
| Types (50-143) | job, queue, completed item, speakers, auth user, usage, admin | n/a | replace with `Extraction` history record and engine types |
| `UI_STRINGS` en/es (146-509) | all copy, ~360 lines, flat keys | none | **keep the approach, move to locale files** (`i18n/en.json`, `es.json`), drop auth/admin/folder/queue strings, add legal and platform-auth strings |
| Format helpers (510-541) | duration, bytes, date-time, basename | none | keep (move to `lib/format.ts`) |
| `transcriptFileUrl` (543) | link to a server-side output file | `/api/output/file` | delete (transcripts are produced in the browser) |
| `routeFromHash` (551) | `#/`, `#/app`, `#/admin` routing | none | replace with real path routing (needs `/auth/*`, `/terms`, `/privacy`) |
| `HomeView` (558-617) | landing page: hero, how-to, privacy, requirements | none | **keep content, rewrite**: must offer log in and sign up, footer with Terms, Privacy, Contact; privacy copy must say audio never leaves the browser |
| `AdminView` (618-932) | user admin, usage summary, roles, create user | `/api/admin/*` | delete (out of hosted v1) |
| Pipeline step indicator (933-994) | 4-step progress view of a job | none (reads `JobState`) | keep the idea; feed it from the browser engine |
| `App()` (995-2049) | everything else, below | | |
| - auth (1070, 1387-1415, 1578-1620) | own login/register/logout, `/api/auth/me` | `/api/auth/*` | **replace** with `PlatformAuthProvider` / `PlatformAuthForm` and `/auth/*` routes |
| - health (1143) | backend health ping | `/api/health` | delete |
| - folder picking (1421-1485, 1625-1700) | native folder picker, mkdir | `/api/system/*` | delete; replace with file picker plus a user-entered folder label |
| - job queue (1188-1320, 1488+, 1719-1850) | submit, poll, cancel, reorder jobs | `/api/jobs/*` | delete; replace with a single in-browser engine run and its progress |
| - output list / speakers / rename (1108, 1325-1380, 1943-2045) | list finished transcripts, read speakers, rename speakers | `/api/output/*` | **keep the features**, implement over in-memory result (speaker rename is a real capability); download via Blob |
| - recent activity / usage (1124, 1854-1940) | per-user run history | `/api/usage/runs` | replace with the **history interface** (`localStorage` or `rethla_extract.extractions`) |

## Browser engine today
`prototype/browser-poc/` is 279 lines: `worker.js` (ASR), `diar-worker.js` (diarization, WebGPU), `pipeline.html`, `caps.html`, `index.html`, `diar.html`,
and three sample wavs. It is a POC, not a module. It still needs: a typed `engine/` interface (`transcribe(file, opts) -> progress events -> result`),
the speaker-to-text merge, and WebGPU feature detection.

## Keep / delete summary
- **Keep (rewrite into modules):** landing content, language switch (EN/ES), format helpers, pipeline step indicator, speaker rename, transcript download.
- **Replace:** auth, history, routing, folder handling.
- **Delete:** admin, job queue, health, folder picker, usage API, `VITE_AUTH_DISABLED`, the Vite `/api` proxy.
- **Estimate:** new code is roughly 600-900 lines across modules (shell, auth routes, history, engine wrapper, legal pages, locale files) plus tests.
  Roughly 1,300 lines of `App.tsx` go away.

## Open points
- Is the transcript output format (txt, srt, json, ...) a contract the user relies on? The old backend defined it; the in-browser version must
  decide. Check `backend/app` before Phase 1.
- Speaker rename needs the engine's result shape: decide that in the `engine/` interface, not ad hoc.
