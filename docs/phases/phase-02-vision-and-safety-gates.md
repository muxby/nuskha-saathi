# Phase 2 — Vision and Safety Gates

**Original sprint day:** Sunday 22 November 2026

**Implementation review:** 28 November 2026

**Depends on:** Phase 1 formulary, ceilings, and interaction client.

**Goal:** Convert a photo into structured medicine information, apply deterministic refusal checks, and distinguish unreadable handwriting from a failed photo-reading service.

Paths below are relative to `nuskha-saathi/backend/` unless stated otherwise. Implementation status does not imply a fresh live-provider or clinical acceptance test.

## Implemented components

| File | Responsibility |
| --- | --- |
| `services/vision_extractor.py` | Configurable Gemini, OpenRouter, and FreeAPI ImgChat extraction with provider fallback and validated structured output. |
| `schemas/vision.py` | `VisionExtraction` and `ExtractedLine` contracts, numeric normalization, and bounded crop coordinates. |
| `services/image_ops.py` | Image validation and Pillow cropping/thumbnail helpers. |
| `services/safety_gate.py` | Deterministic confidence, medicine-resolution, quantity, and dose-ceiling checks; filtering of clear non-medication lines. |
| `services/scan_service.py` | Extraction → resolution → safety → interactions → response and telemetry. |
| `schemas/responses.py` | Scan, strip, medication, interaction, and telemetry response contracts. |
| `routers/scan.py` | Scan and strip upload routes, saved audio access, and related vision endpoints. |
| `routers/cabinet.py` | Scan finalization: Urdu audio, QR payload, and persistence. |
| `services/urdu_formatter.py` | Fixed engine guidance and refusal wording. |
| `main.py`, `Dockerfile` | FastAPI setup, configurable CORS, routes/static files, Docker runtime with ffmpeg. |

## Photo reader configuration and contract

With `VISION_PRIMARY=auto`, configured readers are tried in order: **Gemini → OpenRouter → FreeAPI ImgChat**. `VISION_PRIMARY` can prefer an available reader. Gemini's default is `gemini-2.5-flash`; OpenRouter models and fallback models are environment-configurable. Do not document one optional reader as the only supported model.

Gemini extraction requests use temperature 0, a JSON response MIME type, and a response schema. Provider output is normalized and validated into `VisionExtraction`; invalid output is not a clinical safety decision. Retries and model/provider fallbacks are bounded by the extractor implementation. If all readers fail, the response remains closed to dosing and reports the reader outcome.

Each extracted line supports:

```json
{
  "raw_text": "Tab Leflox 500mg 1xOD x 5 days PC",
  "brand_or_salt_guess": "Leflox",
  "strength_mg": 500,
  "dosage_form": "tablet",
  "morning_qty": 1,
  "afternoon_qty": 0,
  "night_qty": 0,
  "meal_timing": "after_food",
  "duration_days": 5,
  "ocr_confidence": 0.94,
  "bbox_1000": [210, 120, 295, 840]
}
```

The parent object contains `extracted_lines` and `image_quality_warning`. Unknown strength, quantities, duration, and bounding box can be null. `bbox_1000` is `[ymin, xmin, ymax, xmax]` on a 0–1000 grid; coordinates are clamped by the schema. Refusal crops are returned when a usable crop can be produced.

Photos may be sent to multiple configured providers during fallback. Disable optional third-party readers for data that must not leave the approved provider boundary; see [deployment configuration](../DEPLOYMENT.md).

## Deterministic locks and current exceptions

| Condition | Result |
| --- | --- |
| Confidence below **0.85**, above 1, or non-finite | `REFUSED_BLURRY` |
| No resolved entry, or non-finite/matching score below **82** | `REFUSED_UNKNOWN_DRUG` |
| Invalid quantity, invalid strength, single-dose ceiling breach, or known daily total above its ceiling | `REFUSED_DOSAGE_ANOMALY` |

The resolver also rejects ambiguous close matches. Optional web resolution can supply an entry for an unknown medicine, after which the deterministic gate runs again. That lookup is separate from the curated formulary and should be disclosed when enabled.

The current gate has explicit handling for topical entries and missing strengths: a listed single common strength can be used when the line is not marked with `?`; otherwise missing strength is refused. Unknown daily quantities are not evidence that the daily dose was verified. Keep these cases visible in review rather than describing the implementation as refusing every missing field.

Refused medication responses contain refusal text and available crop data, with no verified dosing schedule. Audio may explain a refusal; it must not invent a dose for the refused line. Non-medication headers, vitals, and advice are filtered before medication evaluation.

## Scan API and outcomes

`POST /api/v1/scan-parchi` accepts an uploaded image and patient/cabinet context. Upload reading is bounded at **8 MB**, with MIME and image checks. The scan returns:

- Identity/context: `scan_id`, `patient_id`.
- Results: `overall_status`, `medications`, `interactions`, `vision_status`.
- Guidance: `urdu_script`, `audio_urdu_url`, `audio_qr_payload`, `whatsapp_scheduled`.
- Telemetry: `vision_ms`, `resolver_ms`, `openfda_ms`, `tts_ms`, `total_ms`, `estimated_cost_usd`, `estimated_cost_pkr`.

`overall_status` is `REFUSED` when all medicine lines are refused and there are no interactions, `ACTION_REQUIRED` for mixed refusals or returned interactions, and `VERIFIED` otherwise. `VERIFIED` describes the engine's checks, not a medical guarantee. Cost fields are estimates, not a provider billing record.

Reader status is separate:

| `vision_status` | Meaning for the frontend |
| --- | --- |
| `OK` | The photo was analysed. Individual medicine checks may still refuse a line. |
| `INVALID_IMAGE` | Uploaded bytes are not a valid image. |
| `UNREADABLE` | The reader returned nothing usable. |
| `NOT_CONFIGURED` | No reader was available to analyse the photo. |
| `SERVICE_UNAVAILABLE` | Provider/service failure prevented a usable read. |

The last two are service problems, not evidence that the patient's handwriting is blurry. The frontend's `VisionNotice` reflects this distinction.

## Strip verification

`POST /api/v1/verify-strip` compares a strip photo with supplied prescription medicine context. It returns `scan_id`, `matched_line_id`, `expected`, `detected_on_strip`, `verification_status`, thumbnail URL, Urdu verdict, and optional audio URL.

The five statuses remain `EXACT_MATCH`, `GENERIC_EQUIVALENT_MATCH`, `STRENGTH_MISMATCH`, `WRONG_MEDICINE`, and `UNREADABLE_STRIP`. A 250 mg strip against a 500 mg prescription must remain a strength mismatch. The frontend enables checking for verified medication lines; the API compares the supplied context and should not be described as independently authorizing a prescription or a substitution.

## Acceptance and verification

Run from the repository root after setup:

```bash
make test-backend
make eval
```

Relevant tests include `test_safety_gate.py`, `test_scan_e2e.py`, `test_edge_cases_and_routes.py`, `test_vision_status.py`, and `test_security.py` under `nuskha-saathi/backend/tests/`.

Repeatable acceptance checks:

- Confidence 0.84 refuses and 0.85 clears the confidence boundary, subject to the other checks.
- `Leflox 5000 mg` refuses; `Augmntin` resolves; unknown names remain refused without a usable resolution.
- Cached interaction evidence remains available with live lookups off.
- Strip mismatch/exact/generic-equivalent cases keep their distinct outcomes.
- Oversized/unsupported uploads are rejected; corrupt image bytes produce an honest image outcome.
- Missing keys, rejected providers, timeouts, malformed output, and successful reads produce the corresponding reader states.
- Refused lines do not acquire a dosing schedule or become a verified medicine through UI presentation.

Mocked extraction tests and the deterministic benchmark do not establish real handwriting accuracy or current provider availability. Record a live scan separately when an approved sample and configured provider are available. Keep all work local until a release is explicitly requested.
