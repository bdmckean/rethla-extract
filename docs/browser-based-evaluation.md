# Browser-Based (Client-Side) Architecture Evaluation + platform_v Adaptation

**Version:** 0.4 (hybrid plan adopted; test plan added)
**Last updated:** 2026-10-20

---

## 1. Goal and status

**Decision (2026-10-20): adopt the hybrid approach (Option D, §3.1).** Offer both a private in-browser mode and a server mode, chosen per document after a capability check. Browser mode is the default where the machine supports it; server mode covers weak hardware and users who want best quality. See §7 for the plan and §8 for the test plan.

**Goal:** user audio and transcripts never reach a Rethlasoft server (legal/medical confidentiality — the README's "local-first" promise), while still deploying through **platform_v** for auth, billing and ops.

**What this doc is:** desk research, a read of both codebases, and a first measured ASR prototype (§6). Diarization was prototyped too (§6.2), on one two-speaker interview only.

## 2. Current pipeline (what would have to move)

`backend/app/transcription/pipeline.py` (WhisperX): load Whisper (`large-v3`, ASR language `es`) → transcribe → forced alignment (wav2vec2) → pyannote diarization (needs gated HF token) → assign speakers to words. `backend/app/api/routes/jobs.py` runs an in-process job queue; audio is uploaded to the backend. A separate research repo (`transcript_extraction_dev`) adds an Anthropic LLM pass that names speakers.

## 3. Options

| | A. Hosted (current plan) | B. Browser-only | C. Local app + online licensing |
|---|---|---|---|
| Audio leaves device | Yes (server, MinIO) | **No** | **No** |
| ASR quality | large-v3 | small–turbo (see §4) | large-v3 |
| Diarization | pyannote 3.1 (full) | segmentation-3.0 ONNX, weaker | pyannote 3.1 (full) |
| Server compute/GPU cost | High (GPU worker) | **None** | **None** |
| Install friction | None | None (but 0.2–1.6 GB model download, WebGPU needed) | High (Docker/Python/ffmpeg/HF token) |
| platform_v fit | Poor (§5) | **Good** | Moderate |

### 3.1 Option D: hybrid (adopted)

| | Private mode (browser) | Server mode |
|---|---|---|
| Audio leaves device | **No** | Yes, explicit per-document consent |
| ASR / diarization | turbo-class, basic clustering | large-v3, pyannote 3.1, alignment, LLM speaker naming |
| Works on weak hardware | No | Yes |
| Our compute cost | None | GPU worker per job |

Rules:
- A startup capability check (`prototype/browser-poc/caps.html`) decides which modes are offered. Browser mode is greyed out with a reason if the check fails.
- The user chooses; we only recommend. Server mode is never selected silently.
- Both modes write the same transcript JSON so the editor and exports (TXT/JSON/DOCX) work with either.
- The README's "local-first" claim must be reworded: local-first by default, server processing only on explicit opt-in.

## 4. Browser feasibility findings

**ASR.** transformers.js (v4) runs ONNX Whisper on WebGPU, 10–100× faster than the WASM fallback. `whisper-large-v3-turbo` exists as a WebGPU f16 build (~809M params, ~1.6 GB download), so large-class quality is reachable on machines with a decent GPU/unified memory; weaker machines fall back to WASM and become impractically slow for hour-long interviews.

**Accuracy by model size (Common Voice 13 WER):**

| | small | medium | large-v2 | large-v3 |
|---|---|---|---|---|
| Spanish | 9.70% | 6.38% | 5.16% | 4.38% |
| Catalan | 25.22% | 17.48% | 14.94% | 13.67% |

Catalan roughly doubles the error of Spanish at every size, and your audio is Spanish with Catalan mixed in. `small` is likely unacceptable; **turbo/medium is the minimum worth testing.**

**Diarization.** `onnx-community/pyannote-segmentation-3.0` loads in transformers.js (`AutoModelForAudioFrameClassification`), but that is only the *segmentation* half. Speaker *clustering* needs a speaker-embedding model plus clustering code (e.g., WeSpeaker ONNX + agglomerative clustering) that you'd write/port in JS. Feasible, not turnkey; expect weaker results than the full pyannote 3.1 pipeline on overlapping speech. Licensing of the gated pyannote models for redistribution inside a web app must be checked.

**Forced alignment.** WhisperX's wav2vec2 alignment has no ready browser equivalent; use Whisper's own word timestamps instead (less precise, which affects speaker-to-word assignment at turn boundaries).

**Other constraints.** Long audio needs chunked decoding and a Web Worker so the tab doesn't freeze; browser memory caps (esp. Safari/mobile) limit model size; models must be cached (Cache API/OPFS) so users download once. Audio decoding via WebAudio/ffmpeg.wasm replaces the server ffmpeg.

**Speaker naming (LLM pass).** Cannot be both private and cloud-LLM. Options: drop it, let the user type speaker names, bring-your-own-key with explicit opt-in (only text, never audio, leaves the device), or a small local model (WebLLM).

## 5. platform_v: what needs to change

platform_v facts (from `APP_INTEGRATION_GUIDE.md`, `PRD.md`, `sdlc.md`, `shared/typescript/auth`):
- One shared Coolify host on Hetzner (`cpx22`, **no GPU**); apps are separate Coolify projects; deploy driven from `infrastructure/deploy` and currently **hardcoded to schengen_calc** (generalization is a platform TODO).
- Apps are expected to be a **buildable static SPA** (`npm ci && npm run build` → `dist/`), with a read-only deploy key to the private repo. Staging auto-deploys on push to `main`; production is manual, tagged.
- Auth: self-hosted GoTrue via `@rethlasoft-platform/auth` (React `PlatformAuthProvider`, `usePlatformAuth`); data via PostgREST with the same JWTs. Package is on GitHub Packages (needs `GITHUB_PACKAGES_TOKEN` at build time).
- Billing: platform billing service (Stripe) writes entitlements; `rethla_extract` pricing is already in the PRD (1 free document, $20/€18 30-day pass, $5/€4 monthly, $48/€38 annual; Valencia Conservatory unlimited trial grant). Billing is built but **not yet deployed**.
- PostHog analytics and a `workflow_events` table; legal pages (ToS, Privacy), branding, robots/sitemap/OG assets required.
- Platform PRD Phase 2 is gated on backups/restore drill, CI and monitoring.

### Changes by option

**Common to all options**
1. Replace the home-grown auth (`app/auth.py`, `app/api/routes/auth.py`, `admin.py`, `User`/`UserSession` models, scrypt/cookies, bootstrap token) with `@rethlasoft-platform/auth`. Roles/admin move to platform roles (`owner/admin/member`) and entitlements.
2. Usage/free-allowance logic (`usage.py`) → platform entitlements + billing service; "1 free document" becomes an entitlement/usage check.
3. Add `.env.example`, `CLAUDE.md`, ToS/Privacy pages, Rethlasoft branding, `robots.txt`/`sitemap.xml`/OG image, i18n legal copy.
4. Emit `workflow_events` (start/progress/success/failure/cancel, queue wait, run time) and PostHog identity — **metadata only, never audio or transcript text**.
5. Register a deploy key, add an app config for `infrastructure/deploy` (needs the platform's generic-deploy TODO done, or a new `cli_deploy_rethla_extract`).

**Option B (browser-only) — easiest platform fit**
- Delete the backend from the deployed product: no FastAPI, Postgres jobs, Redis, MinIO, GPU worker. App ships as a static `dist/` exactly like schengen_calc.
- Port the pipeline to a Web Worker (transformers.js Whisper + ONNX diarization); jobs/queue state lives client-side (IndexedDB), results exported as TXT/JSON/DOCX locally.
- Entitlement check happens at "start transcription" via the platform (PostgREST/billing) and reports only a usage counter. Caveat: client-side enforcement is bypassable; acceptable for a $5/mo tool but must be a conscious decision.
- Add COOP/COEP headers (for threaded WASM / SharedArrayBuffer) in the Coolify/Traefik config; serve model files from a CDN or Hugging Face with caching.

**Option C (local app)**: web front-end stays on platform_v for login/billing/downloads; the processing app is a separately distributed Docker/desktop build that validates a license token against platform_v. Keeps current Python code; needs a license/entitlement endpoint and update distribution.

**Option A (hosted)**: needs what platform_v doesn't have — a GPU worker, queue, object storage — and conflicts with the privacy goal. Not recommended unless privacy is dropped.

## 6. Prototype results

### 6.1 ASR

Prototype: `prototype/browser-poc/` (static page + module Web Worker, transformers.js v3 from CDN, no backend; audio never leaves the machine). Test input: first 10 min of "Entrevista Merche AMPA" (Spanish, some Catalan), 16 kHz mono. Reference: the existing WhisperX `large-v3` output for the same interview (`transcript_app/Entrevista Merche AMPA_after_align.json`). Hardware: Apple Silicon Mac, Chrome 154, WebGPU (Metal).

| Model | Load (cached) | Decode 600 s audio | Real-time factor | Difference vs WhisperX |
|---|---|---|---|---|
| `onnx-community/whisper-large-v3-turbo`, q4 | 2.9 s | 334 s | 0.56 | **12.2% WER** (1545 vs 1484 words) |

Notes and caveats:
- WER here is *difference from WhisperX*, not from a human transcript; WhisperX is not ground truth, and text normalization was simple (lowercase, strip punctuation). A spot check of one minute showed the same content with extra short utterances at the boundaries and a few Spanish/Catalan word differences.
- Works end to end with no server. A 60 s clip had the same real-time factor (0.55), so it scaled linearly to 10 min with no memory problem on this machine.
- The very first run also downloads the model (hundreds of MB); that time was not measured. Load time above is from the browser cache.
- Chrome run under automation needed `--enable-unsafe-webgpu --ignore-gpu-blocklist`: the default automation profile reported **no WebGPU adapter**. Real users on supported hardware shouldn't need flags, but this confirms WebGPU availability is a real compatibility risk to test on target machines.
- Not yet measured: other models (medium/small, q8/fp16), word-level timestamps, peak memory, other browsers/hardware, a full-length (~17 min and 1 h+) file, and the diarization pipeline.

**Interim read:** ASR in the browser is viable on a modern Apple-Silicon Mac at roughly half real time. Whether 12% divergence from WhisperX is acceptable needs a human check of the Spanish/Catalan passages. 

### 6.2 Diarization (in browser, WebGPU)

Prototype: `prototype/browser-poc/diar.html` + `diar-worker.js` (transformers.js v4, no backend). Pipeline: `onnx-community/pyannote-segmentation-3.0` on 10 s windows (keep single-speaker frames ≥0.8 s, drop silence and overlap) → one `onnx-community/wespeaker-voxceleb-resnet34-LM` embedding per segment → average-linkage agglomerative clustering on cosine distance, **told k = 2**. Same 10-min excerpt; reference is the WhisperX/pyannote-3.1 speaker labels (2 speakers), compared in 50 ms frames with the best cluster-to-speaker mapping.

| Measure | Result |
|---|---|
| Segmentation + embeddings + clustering, 600 s audio | 49 s + 4 s + 0.9 s (~0.09× real time); models load in ~0.6 s cached |
| Reference speech covered by a predicted speaker | 84.3% |
| Correct speaker, of covered speech | **93.9%** |
| Correct speaker, of all reference speech | 79.2% |

Caveats: the reference is another model's output, not human labels; only one interview with two clearly distinct speakers (the Merche interview), so this is the easy case; k was supplied (automatic speaker counting via a distance threshold is untested); the 16% uncovered speech is mostly overlaps and sub-0.8 s utterances that this simple version discards (pyannote 3.1 handles overlap and short turns better); first-run model download time not measured.

**Interim read (replaces "diarization is the deciding unknown"):** a basic browser diarizer is feasible, fast, and gets the speaker right ~94% of the time where it assigns one. The remaining work is closing the 16% coverage gap (assign dropped frames to the nearest/overlapping speaker, or embed with overlapping windows), merging speakers into the Whisper text by time overlap, and testing 3+ speakers, phone-call audio and a 1 h file.

## 7. Plan (hybrid)

Order of work:
1. **Capability check** (done as prototype: `prototype/browser-poc/caps.html`). Run it on real target machines to fill the §8 matrix.
2. **Shared transcript JSON format** (segments, words, speakers, source = `browser|server`). Design before building either pipeline further.
3. **Finish browser pipeline:** merge speakers into Whisper text by time overlap, close the 16% diarization coverage gap, chunked decoding with IndexedDB checkpoints for long files.
4. **Mode picker + consent flow + legal copy** (ToS, Privacy, data retention/deletion for server mode).
5. **Server mode on platform_v:** platform_v has no GPU, so this needs a separate GPU worker, queue and object storage. Reuse the existing FastAPI/queue/MinIO backend; deploy the GPU worker only if §8 results show enough users fail the capability check.
6. **Common platform_v work** (§5): auth, entitlements, branding, analytics (metadata only). Server mode is metered; billing tiers need updating for GPU cost.

## 8. Test plan

**Goal:** learn which users and machines get browser mode and which need server mode. Baseline input everywhere: the 10-min Merche excerpt.

**Hardware tiers:** T1 Apple Silicon 16 GB+ (done); T2 base Apple Silicon 8 GB; T3 Intel Mac; T4 Windows integrated GPU (Xe/Iris); T5 Windows + NVIDIA; T6 old Windows laptop 4-8 GB; T7 managed/corporate machine (conservatory IT); T8 Linux/Chromebook; T9 iPad/phone.
**Browsers (normal, non-automated profile):** Chrome, Edge, Safari, Firefox.

Tests, in priority order:
1. **WebGPU availability:** run `caps.html`; record adapter, flags needed, buffer limits. Pass = adapter with no flags.
2. **Model load:** cold download (also on throttled ~20 Mbps) and cached load of turbo q4; peak memory; tab crashes; cache persistence across restarts.
3. **ASR speed/accuracy:** real-time factor, WER vs WhisperX, human spot check of 3-5 Catalan passages; try medium/small and q8 where turbo fails. Pass = RTF <= 1.0 and WER <= ~15% with no Catalan disasters.
4. **WASM fallback:** WebGPU forced off, 2-min clip, smallest usable model, to price the no-adapter case.
5. **Diarization:** 3+ speakers, phone/noisy audio, overlap, automatic speaker count (distance threshold). Pass = >= 90% correct of covered, >= 85% coverage.
6. **Long files:** 17 min and 60+ min; memory growth, background throttling, sleep/lid-close; resume from IndexedDB after crash.
7. **Browser-specific:** Safari/Firefox WebGPU, threaded WASM (COOP/COEP), module workers.
8. **Thermal/battery:** 60-min file on battery; throttling, drain.

Output: one table, device x browser -> adapter, model that loads, RTF, WER delta, diarization accuracy, verdict (works / degraded / fails).

### 8.1 Predictions (guesses made before running; to be checked against results)

| Environment | Prediction |
|---|---|
| T1 Apple Silicon 16 GB+, Chrome/Edge | **Works well** (measured RTF 0.56) |
| T2 base 8 GB Apple Silicon | Probably works; memory tight on 60-min files |
| T5 Windows + NVIDIA | Works, likely faster than T1 |
| T4 Windows integrated | Works but slower, maybe 1-2x real time |
| T3 Intel Mac | Marginal; blocklist and slow GPU |
| T6 old low-RAM Windows | Fails or unusable (no adapter -> WASM; 1.6 GB model may crash tab) |
| T7 managed/corporate | Unpredictable; likely partial failure |
| T8 Linux/Chromebook | Mostly fails |
| T9 iPad/phone | Fails for turbo |
| Safari | 50/50 (newer WebGPU, tighter memory) |
| Firefox | Likely WASM fallback |

By task: two-speaker Spanish interviews work on strong hardware; Catalan-heavy passages are the main quality risk; 3+ speakers and phone audio likely degrade diarization below 90%; overlaps are partly lost; files over ~1 h work only on strong hardware with checkpointing.

**Expected outcome:** browser mode for recent Mac / decent-GPU Windows on Chrome/Edge, files under ~1 h, mostly two speakers; server mode for everything else.

## 9. Open questions

- Will target clients (conservatory, legal, medical) accept server mode at all? If not, weak-hardware users get no option, and Option C (local app) returns.
- Acceptable accuracy loss for Spanish+Catalan vs. `large-v3`?
- Is client-side entitlement enforcement acceptable for browser mode?
- Can pyannote-derived ONNX weights be redistributed/loaded by a commercial web app under their license?
- Minimum supported hardware/browser (WebGPU required?).
- Tolerance for a 1.6 GB first-run download?
- Server mode cost per audio hour and how it maps to the PRD pricing tiers.
- GPU worker hosting: rented GPU box vs serverless per-job.

## Sources

- [Whisper large-v3-turbo WebGPU f16 weights](https://huggingface.co/benderrodriguez/whisper-large-v3-turbo-webgpu)
- [Browser Speech Recognition in 2026: Whisper and the STT Landscape](https://offlinetts.com/blog/browser-speech-recognition-whisper-comparison/)
- [transformers.js pyannote model source](https://app.unpkg.com/@huggingface/transformers@4.2.0/files/src/models/pyannote/modeling_pyannote.js)
- [Whisper-LM: Improving ASR Models with Language Models for Low-Resource Languages](https://arxiv.org/pdf/2503.23542) (Catalan/Spanish WER table)
- Local: `platform_v/APP_INTEGRATION_GUIDE.md`, `platform_v/PRD.md`, `platform_v/sdlc.md`, `platform_v/shared/typescript/auth/README.md`
