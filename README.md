# Nuskha Saathi · نسخہ ساتھی

**Photograph the parchi. Review the medicines. Hear guidance in Urdu.**

Built for the CYE 2026 Hackathon (finale: 2 December 2026, Pak-China Friendship Center, Islamabad).

[Hosted frontend](https://nuskha-saathi-rose.vercel.app) · [API docs](https://nuskha-saathi-api.vercel.app/docs) · [Pitch video](docs/videos/Nuskha%20Saathi%20-%20Scored%20Pitch.mp4) · [Pitch deck (PDF)](docs/Nuskha_Saathi_CYE2026_Pitch_Deck.pdf)

![Nuskha Saathi home screen on desktop](docs/ui-redesign/desktop.png)

## The Problem

Handwritten prescriptions (*parchis*) can leave patients and caregivers uncertain about medicine names, doses, and timing. Instructions from different doctors can also be difficult to reconcile, and a medicine strip may not match the prescription. This project addresses those comprehension and checking tasks; it does not claim measured reductions in medication errors or antibiotic resistance.

## Our Solution

Take a photo of the parchi. Nuskha Saathi shows what it could read, flags what it could not, warns about dangerous combinations, lays out the day as morning / afternoon / night, and reads the instructions aloud in Urdu. It can also check the physical medicine strip against the prescription.

It is a comprehension and safety-flagging companion. It does not diagnose, prescribe, or tell anyone to change a medicine.

## Design Choices

**Vision extracts; deterministic rules check.** The photo reader returns candidate medicine text, confidence, and coordinates. Code checks medicine resolution, confidence, quantities, and configured dose ceilings before building the response. Optional model-assisted web lookup can supply entries for medicines missing from the local formulary; those entries are checked again by the gate but are not equivalent to curated formulary evidence. These checks support review and do not establish that a prescription is medically safe.

- **Explicit refusal states.** Model-reported confidence below 0.85, an unresolved medicine or matching score below 82, and dose-ceiling breaches produce refusal states. Confidence is a model output, not a measured probability of correctness. Refused lines include pharmacist guidance and a crop when available, without a verified dosing schedule. Audio may explain the refusal; it does not supply a dose for that line.
- **Built for Pakistani medicine.** A curated formulary of 332 Pakistani brands maps each brand to its generic salt, with WHO AWaRe antibiotic tiers and dose ceilings. openFDA is only ever queried with salts, never brand names.
- **Cross-doctor interaction checks.** New scans include medicines saved in the active cabinet for the same patient ID, alongside any supplied cabinet context. The Brufen/Warfarin demo illustrates a known interaction. Warnings show source wording from the FDA label; missing medicines or missing interaction evidence can limit coverage.
- **Physical strip check.** Compares the photographed strip with the selected prescription medicine: exact match, generic equivalent, wrong strength, wrong medicine, or unreadable strip. A generic-equivalent result is not permission to substitute without professional advice.
- **Day-3 antibiotic check-in support.** Includes an in-app preview and WhatsApp reminder/reply routes, with optional voice notes. Live sending needs Twilio or Meta credentials and an explicit send request; a scan alone does not schedule a future WhatsApp message (see [Progress](#progress)).
- **Offline demonstrations and saved records.** Five deterministic demo cases and previously saved browser records can be opened offline once the application assets are cached. Fresh photo extraction and server-generated speech require reachable services. Cached interaction evidence covers 73 pairs; absence of a warning is not proof that a combination is safe.

Intended users: OPD desks, Lady Health Workers, pharmacy counters, and patients and caregivers directly. These are the deployment targets from our plan, not measured results.

## Demo

| English | Urdu |
| --- | --- |
| ![English mobile](docs/ui-redesign/phone-en.png) | ![Urdu mobile](docs/ui-redesign/phone-ur.png) |

- **Scan:** live camera or upload, photo downsized in the browser for slow networks.
- **Result:** a review headline, verified/refused lines, available refusal crops, and interaction banners with FDA source text. Provider failures are shown separately from unreadable handwriting.
- **Day plan and dose cards:** printable, with a QR code that replays the Urdu audio.
- **Urdu voice:** fixed, pre-decided sentences spoken by a neural Urdu voice.
- **Strip check:** "Dawai Check Karein".
- **My medicines:** cross-doctor cabinet, one-tap clear.
- **Offline demo:** add `?demo=offline` to the URL, or tap the header logo three times.
- **Dev Proof panel** (opt-in in Settings): stage timings, estimated cost, fuzzy scores, raw openFDA excerpts, and the 30-case benchmark.

The screenshots above show the homepage; see the linked pitch video for presentation context.

---

## Team 5 LOGs: Contributors & Engineering Ownership

> [!IMPORTANT]
> **Nuskha Saathi (نسخہ ساتھی)** was architected, coded, filmed, and presented for **CYE 2026** (Pak-China Friendship Center, Islamabad) by **Team 5 LOGs**. All 5 members contributed to full-stack engineering and jointly co-authored the pitch deck (PPT).

| # | Team Member | Role | Core Contributions |
| :-: | --- | --- | --- |
| **1** | **Mughees Kundi** | Lead Coding & AI | Main full-stack coding, AI & Urdu TTS pipeline, cloud deploy & team PPT |
| **2** | **Mubeen Khalid** | Lead Coding & Video | Main backend & UI coding, clinical dose flows, pitch video & team PPT |
| **3** | **Hussain Abbas** | Architecture & Coding | System architecture, safety-gate rules, API data modeling & team PPT |
| **4** | **Muhammad Abubakar** | Coding & Video Prod. | Module coding, formulary & safety testing, video scripting & team PPT |
| **5** | **Ashar Ahmed** | Coding, QA & Video | Module coding, automated E2E testing, pitch video editing & team PPT |

**Shared Team Highlights for Judges:**
- **Collaborative Engineering:** All 5 members contributed code, clinical validation, and the final hackathon pitch presentation (PPT).
- **Main Codebase & Architecture:** **Mughees Kundi** and **Mubeen Khalid** led end-to-end backend/frontend implementation; **Hussain Abbas** led system architecture and deterministic safety-gate design.
- **Pitch Video Production:** **Muhammad Abubakar**, **Mubeen Khalid**, and **Ashar Ahmed** directed, scripted, and edited the hackathon pitch video.
- **Technical Stack Delivered:** 332-brand Pakistani formulary, 73 interaction pairs + openFDA checks, vision/strip safety gates, 10s caring neural Urdu TTS, live reminders, and bilingual PWA deployed on Vercel.

---

## How It Works

```mermaid
flowchart LR
    A[Phone: bilingual Next.js PWA] -->|photo| B[FastAPI backend]
    B --> C[Configured photo readers]
    C -->|structured extraction| E[Local formulary resolution]
    E -.->|unknown medicine, if enabled| X[Web medicine lookup]
    E --> D{Deterministic safety checks}
    X --> D
    D -->|refused| R[Pharmacist guidance and available crop]
    D -->|verified lines| F[Interaction checks: live openFDA and local cache]
    F --> G[Engine guidance converted to Urdu script]
    G --> H[Server Urdu TTS or device voice fallback]
    B <--> S[(SQLite: cabinet, scans, reminders)]
    B -.-> W[Optional WhatsApp send and reply routes]
```

**Safety gate** ([`safety_gate.py`](nuskha-saathi/backend/services/safety_gate.py)): confidence below 0.85 → `REFUSED_BLURRY`; unresolved medicine or fuzzy score below 82 → `REFUSED_UNKNOWN_DRUG`; invalid/over-ceiling doses → `REFUSED_DOSAGE_ANOMALY`. Topical entries and missing strengths have explicit handling, including use of a single listed strength in eligible cases. Unknown quantities do not establish a checked daily total. See [Phase 2](docs/phases/phase-02-vision-and-safety-gates.md) for the current rules and exceptions.

| Layer | Tech |
| --- | --- |
| Frontend | Next.js 16, React 19, Tailwind, Lucide, `qrcode.react`, Noto Nastaliq / Naskh Urdu fonts, service worker for offline |
| Backend | FastAPI, Pydantic, Pillow, RapidFuzz, httpx |
| Vision | Google Gemini (`gemini-2.5-flash`), optional OpenRouter and FreeAPI ImgChat as fallbacks |
| Clinical data | Team-curated `pk_formulary.json` (332 brands) and `pk_interactions_fallback.json` (73 pairs, FDA excerpts attributed), openFDA Drug Label API, WHO AWaRe tiers |
| Voice | freeapi.pro Urdu neural voices (Uzma, Asad, Gul, Salman), Azure Speech fallback, Uplift Scribe -> FreeAPI Transcribe -> Gemini -> OpenRouter for speech-to-text |
| Storage | Local SQLite on the backend instance (ephemeral `/tmp` on Vercel serverless); reference Postgres schema in [`backend/sql/supabase_schema.sql`](nuskha-saathi/backend/sql/supabase_schema.sql) |
| Hosting | Vercel (frontend PWA & FastAPI backend) |

Full API list, environment variables, and disclosure of every third-party service are in [`nuskha-saathi/README.md`](nuskha-saathi/README.md). What each service receives is in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md), and the safety contract is in [`docs/SECURITY_PLAN.md`](docs/SECURITY_PLAN.md).

## Progress

Implementation snapshot: **28 November 2026**, following the planned 21–27 November sprint ([phase docs](docs/phases)). Code presence, recorded test results, deployment, and user validation are separate kinds of evidence. Phases 4–7 retain their original planning documents.

| Phase | Focus | Status |
| --- | --- | --- |
| 1. Data and clinical engine | Formulary, interaction cache, resolver, openFDA client | Implemented: 332 brands and 73 pairs; original size targets were 200 / 60 |
| 2. Vision and safety gates | Extraction, refusal locks, scan/strip routes, reader failure states | Implemented, with automated tests; real handwriting accuracy still needs validation |
| 3. Frontend and Urdu voice | Bilingual PWA, dose cards, Urdu audio | Implemented; use the hosted links above to check the deployed experience and `/health` to inspect backend readiness |
| 4. Cabinet, WhatsApp, offline | Cross-doctor cabinet, Day-3 support, 5-case offline mode | Cabinet/offline flows and WhatsApp preview/routes are implemented. Live WhatsApp delivery requires configured credentials; automatic future scheduling is not established by a scan |
| 5. Eval and user tests | 30-case benchmark | The [checked-in report](nuskha-saathi/backend/tests/eval_results.json) records 30/30 curated deterministic cases passing. This is not a handwriting-photo accuracy study or a new test run; no user-study results are claimed |
| 6. Polish and submit | Video, deck, disclosure | Video, deck, and disclosure docs are in the repository. Submission status is not confirmed by these files |
| 7. Rehearsal | 90-second demo, Q&A | Planned for 28 Nov – 1 Dec; completion is not recorded here |

**Release checklist:** rehearse the 90-second demo, including one offline run; check [`/health`](https://nuskha-saathi-api.vercel.app/health) before going on stage; confirm submission separately.

**Honest limits.** Live handwriting accuracy across many doctors, native-listener review of less common brand names in Urdu audio, and physical phone cameras still need real-world testing. The free voice and photo-reader providers have no uptime guarantee, and some are for non-commercial use. Vercel serverless backend storage is ephemeral (`/tmp`), so browser persistence backs saved prescriptions and on-site reminders. Regional languages (Pashto, Sindhi) are not shipped.

## Getting Started

Run commands from the repository root. Use Python 3.11+, Node.js 22.18+ with npm, and `make`. For direct Gemini or OpenRouter scans, configure the corresponding backend key. The example configuration also enables keyless third-party photo reading and lookup services; review their data-sharing settings in [DEPLOYMENT.md](docs/DEPLOYMENT.md) before using real patient information.

```bash
make setup
cp nuskha-saathi/.env.example nuskha-saathi/.env
cp nuskha-saathi/frontend/.env.example nuskha-saathi/frontend/.env.local
```

Add backend credentials to the ignored `nuskha-saathi/.env` file. The local frontend uses `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000`; hosted frontend builds need the intended backend URL instead. Never place API keys in `NEXT_PUBLIC_*` variables.

Run these in **separate terminals**:

```bash
make api    # terminal 1: backend on :8000
```

```bash
make web    # terminal 2: frontend on :3000
```

Open `http://localhost:3000`. No key? Open `http://localhost:3000/?demo=offline`. `./nuskha-saathi/start.sh` (or `start.ps1` on Windows) starts both servers at once.

| Command | Covers |
| --- | --- |
| `make test-backend` | Backend safety, data, API, provider, persistence, voice, and security tests |
| `make eval` | 30-case deterministic safety benchmark |
| `make test-frontend` | TypeScript check and frontend unit tests |
| `make test-ui` | Mocked browser and accessibility checks (needs API on :8000 and a running production frontend on :3000) |
| `make test-e2e` | Browser checks against the real backend (same requirements) |

For browser checks, first run `npm run build` and `npm run start` in `nuskha-saathi/frontend/`, with the API running in another terminal. Run these commands for current results; checked-in reports describe their recorded test scope.

## Repository

| Path | Contents |
| --- | --- |
| [Backend](nuskha-saathi/backend) | FastAPI services, clinical reference data, and tests |
| [Frontend](nuskha-saathi/frontend) | Next.js bilingual PWA |
| [Documentation index](docs/README.md) | Deployment, private diagnostics, security, and phase notes |
| [Pitch videos and credit](docs/videos) | Revised/scored pitch videos and music attribution |

## Acknowledgements

Built by **Team 5 LOGs**: Muhammad Abubakar, Ashar Ahmed, Hussain Abbas, Mubeen Khalid, and Mughees Kundi.

**Thanks to:** openFDA (drug label data), WHO AWaRe (antibiotic classification), DRAP, freeapi.pro (Urdu voice), Google Gemini, Noto fonts (OFL). Gulzar Urdu font (OFL) is used in the admin panel.

Pitch video music: "Hiraeth" by Scott Buckley, CC BY 4.0 ([credit](docs/videos/Music%20credit.md)). Neither the FDA nor WHO endorses this application.

## Clinical boundary

Nuskha Saathi helps a patient understand a prescription and raises safety flags. It does not diagnose, prescribe, or authorise changing a medicine. Follow the treating clinician and ask a pharmacist about anything unclear.
