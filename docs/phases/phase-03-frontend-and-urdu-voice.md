# Phase 3 — Frontend PWA and Urdu Voice

**Original sprint day:** Monday 23 November 2026

**Implementation review:** 28 November 2026

**Depends on:** Phase 2 scan, reader-status, strip, and telemetry contracts.

**Goal:** Give patients a bilingual phone experience for reading a prescription, reviewing warnings and dose cards, checking medicine identity, and hearing Urdu guidance without hiding uncertain or unavailable results.

Paths below are relative to `nuskha-saathi/` unless stated otherwise. Features listed as implemented are present in code; device, native-listener, and live-host acceptance still require their own checks.

## Current frontend

The project uses **Next.js 16**, **React 19**, App Router, Tailwind/global styles, and Lucide icons. `frontend/public/manifest.json`, `sw.js`, and application icons supply the PWA assets. English and Urdu are switchable: English is LTR and Urdu RTL through the language provider, rather than forcing every page to RTL. Urdu uses Noto Naskh Arabic with Nastaliq support; English typography includes Inter, Plus Jakarta Sans, and Newsreader.

| Component or route | Implemented role |
| --- | --- |
| `frontend/src/app/page.tsx`, `components/HomeExperience.tsx`, `components/AppShell.tsx` | Hero, primary scan journey, navigation, language/theme controls, and workflow introduction. |
| `components/ParchiCamera.tsx` | Camera capture/retake/review, gallery upload, permission feedback, and supported-device torch controls. |
| `components/ProcessingExperience.tsx`, `components/PrescriptionResults.tsx`, `components/ScanSummary.tsx` | Processing, source/results review, and medicine guidance. |
| `components/VisionNotice.tsx`, `components/SafetyAlertBanner.tsx` | Distinct reader-service problems, refusal states, and sourced interaction warnings. |
| `components/DayPlan.tsx`, `components/VisualDoseCard.tsx` | Morning/afternoon/night plan, meal timing, printable medicine cards, and QR replay. |
| `components/VerificationExperience.tsx`, `components/StripVerifierModal.tsx` | Medicine-strip comparison and its five outcomes. |
| `components/SpeakerButton.tsx`, `components/AudioPlayer.tsx` | Replayable guidance with one active audio source and visible playback/error state. |
| `components/DevProofDrawer.tsx` | Opt-in stage timings, estimated costs, matching scores, and returned interaction evidence. |
| `components/MedicineLibrary.tsx`, `components/ActiveCabinetView.tsx` | Medicine browsing and ongoing-medicine context; Phase 4's original plan remains unchanged. |
| `frontend/src/app/audio/[scanId]/page.tsx` | Saved scan audio/QR replay; deterministic demo scans support cold-instance recovery. |
| `frontend/src/app/admin/page.tsx` | Frontend access to private operational diagnostics. |

All `components/` paths in this table are under `frontend/src/`. The latest hero includes a short introductory Urdu voice guide; this is separate from patient-specific prescription audio.

## Current Urdu voice pipeline

The original Uplift-first TTS plan has been replaced in the active implementation:

1. `backend/services/urdu_formatter.py` creates engine guidance. `urdu_speech.py` and `urdu_names.py` convert supported phrases and medicine names into Urdu script.
2. `backend/services/tts_stt_service.py` uses **FreeAPI.pro neural Urdu TTS** by default, then **Azure Speech** when configured.
3. The browser can fall back to an available device Urdu voice when server synthesis is unavailable. It must show an honest unavailable state if no suitable voice exists, rather than silently using English for Urdu guidance.

`URDU_TTS_VOICE=uzma` is the default. The supported choices are Uzma and Asad (`ur-PK`), and Gul and Salman (`ur-IN`); the private panel can select a voice. Azure uses the selected matching neural voice. FreeAPI requires no API key; Azure uses backend-only `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION`.

The current service handles up to **6,000 characters**, splits scripts into short sentence-aligned chunks (target 280 characters), synthesizes chunks concurrently, and keeps a bounded per-process audio cache. The implementation has per-chunk and total timeouts; it does not guarantee third-party uptime.

| Endpoint | Purpose |
| --- | --- |
| `POST /api/v1/speech` | Speak one line; returns MP3 or an unavailable response so the UI can use the device voice. |
| `POST /api/v1/tts/urdu` | Full prescription Urdu synthesis. |
| `GET /api/v1/audio/{scan_id}` | Retrieve saved script/audio metadata for replay. |
| `POST /api/v1/stt/urdu` | Voice transcription, capped at 25 MB; tries Uplift Scribe → FreeAPI Transcribe → Gemini → OpenRouter. |

Uplift is an optional STT provider in this pipeline, not the current primary TTS provider. Do not enable a regional voice solely because a model exists: Pashto and Sindhi remain outside the implemented voice choices and need native clinical/listening validation.

Third-party TTS receives the spoken guidance. Review the provider/privacy notes in [deployment guidance](../DEPLOYMENT.md) before real patient use. The keyless provider has no uptime guarantee; its documented use limitations also remain relevant.

## Presentation and safety acceptance

- Keep a clear primary scan action, touch-friendly controls, readable Urdu spacing, keyboard focus, and responsive layouts.
- Preserve the distinction between unreadable medicine text and a reader service that never analysed the photo.
- Red means stop/review, amber means clarification is needed, and a verified/green presentation is limited to the engine result. It must not imply blanket clinical safety.
- Refused medicine lines must not receive an invented dose or a verified-looking schedule. Preserve explicit zero, unknown, and confirmed information in the review UI.
- Show interaction wording and provenance; the model does not decide to suppress a warning.
- Strip thumbnails may be attached as verified evidence only after `EXACT_MATCH` or `GENERIC_EQUIVALENT_MATCH`. Generic equivalence still requires the product's substitution caution.
- Audio buttons need visible loading, pause, and unavailable feedback. Keep voice playback synchronized so two guidance clips do not talk over each other.
- QR replay depends on saved audio/metadata and reachable URLs. Instance-local storage can disappear after restart; demo recovery is not a guarantee that every real scan survives a cold deploy.
- Offline fixtures and saved records are distinct from a fresh live scan. Do not present an offline demonstration as a live provider read.

## Local setup and deployment boundary

From the repository root:

```bash
make setup
# Copy the backend example to an ignored .env and configure permitted providers.
cp nuskha-saathi/.env.example nuskha-saathi/.env
cp nuskha-saathi/frontend/.env.example nuskha-saathi/frontend/.env.local
```

Then run `make api` and `make web` in separate terminals. The frontend is `http://localhost:3000`, the API is `http://localhost:8000`, and offline demo mode is `http://localhost:3000/?demo=offline`.

For a hosted frontend, `NEXT_PUBLIC_API_BASE_URL` must point to the intended backend at frontend build time. Backend `FRONTEND_BASE_URL` controls replay links, and `ALLOWED_ORIGINS` controls permitted browser origins. Never put a provider key or admin password in `NEXT_PUBLIC_*` variables. Camera capture requires localhost or HTTPS.

Render's backend blueprint and Vercel frontend instructions are in [DEPLOYMENT.md](../DEPLOYMENT.md). These phase notes do not assert that the latest local revision is deployed. Keep changes local; push or deploy only when explicitly requested.

## Verification

Run from the repository root:

```bash
make test-frontend
make test-backend
```

For build and browser acceptance:

```bash
cd nuskha-saathi/frontend
npm run build
npm run start
```

With the API on port 8000 and production frontend on port 3000, run `make test-ui` and `make test-e2e` from another terminal at the repository root. The UI suite uses mocked API states; the end-to-end suite targets the real backend. Backend `tests/test_urdu_voice.py` and frontend unit tests cover voice/phrase/dose behavior without claiming a live-provider or native-listener result.

Before a release, separately verify on a phone: camera permissions and retake, Urdu/English layouts, refusal and interaction warnings, audible Urdu pronunciation, voice fallback, print layout, and QR replay. Keep reproducible reports in `docs/ui-redesign/` at the repository root. Existing reports are historical evidence, not results from this documentation update.
