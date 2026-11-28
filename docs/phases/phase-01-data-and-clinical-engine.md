# Phase 1 — Data and Clinical Engine

**Original sprint day:** Saturday 21 November 2026

**Implementation review:** 28 November 2026

**Goal:** Resolve Pakistani medicine brands into generic salts and run deterministic safety and interaction checks independently of the photo reader and frontend.

Paths below are relative to the repository root. This document describes the current code, not a new clinical validation or live-provider test.

## Implemented foundation

| Component | Current implementation |
| --- | --- |
| Formulary | `nuskha-saathi/backend/data/pk_formulary.json`: **332 entries**, above the original 200-brand target. |
| Offline interactions | `nuskha-saathi/backend/data/pk_interactions_fallback.json`: **73 pairs**, above the original 60-pair target. Rows carry generic salts, severity, source wording, FDA excerpt, and Urdu warning. |
| Resolver | `services/formulary_resolver.py`: exact aliases, removal of dose/form tokens, phonetic normalization, and RapidFuzz matching. |
| Interaction client | `services/openfda_client.py`: generic-salt allowlist, live label lookup, per-process label cache, and local fallback. |
| Optional catalogue enrichment | `services/medster_client.py`: medicine search/details and price enrichment, separate from safety decisions. |
| Optional web resolution | `services/web_medicine_resolver.py`: lookup and SQLite caching for medicines missing from the local formulary. The scan service re-applies the deterministic gate to returned entries. |
| Persistence | `services/local_store.py`: SQLite storage; runtime locations are controlled by `services/runtime_paths.py`. |

All service paths in this table are under `nuskha-saathi/backend/`.

## Formulary contract

Each row contains `brand_name`, `aliases`, `generic_salts`, `common_strengths_mg`, `max_single_dose_mg`, `max_daily_dose_mg`, `is_antibiotic`, `who_aware_tier`, `drap_shortage_flagged`, `bioequivalent_pk_brands`, and `urdu_category_note`. `is_topical` is supported and defaults to false when omitted.

Antibiotic AWaRe values are `ACCESS`, `WATCH`, or `RESERVE`; non-antibiotics use `NONE`. Dose ceilings and catalogue metadata are application reference data, not permission to prescribe or change treatment.

The resolver returns a `ResolveHit` with an entry and matching score:

- Exact aliases return immediately with score 100.
- Fuzzy candidates require score **at least 82**; short fuzzy keys under five characters are rejected.
- Competing brands less than four score points apart are rejected as ambiguous.
- `Augmntin` resolves to Augmentin's amoxicillin/clavulanate salts; `Leflox` exposes levofloxacin, dose ceilings, and `WATCH` metadata.

A web-resolved entry is not part of the curated local formulary. `MEDICINE_WEB_LIVE=false` disables live web medicine lookup; account for cached entries when preparing a controlled offline demonstration.

## Interaction checks

Only resolved generic salts are sent to openFDA. The client rejects arbitrary brand strings and constructs label searches from allowlisted salts. It reads interaction, boxed-warning, and contraindication text; it can use local evidence when live evidence is unavailable.

The fallback dataset includes these original evaluation pairs:

- ibuprofen + warfarin
- ciprofloxacin + tizanidine
- metronidazole + warfarin
- sildenafil + nitrates
- clarithromycin + simvastatin

The client supports bounded retries with backoff; the quick lookup path uses a shorter attempt budget. A missing live label or absent cached pair does **not** establish that a combination is safe. Preserve the returned evidence source so cached evidence is distinguishable from a live response.

## Configuration

Use an ignored backend `.env` file or hosting environment variables. Copy an example file, never a real credential, into version control.

- `OPENFDA_LIVE` enables or disables live interaction lookups.
- `OPENFDA_API_KEY` is optional; the client can operate without it. An API key is not a Phase 1 completion requirement.
- `MEDSTER_LIVE` and `MEDICINE_WEB_LIVE` independently control optional third-party lookups.
- `NUSKHA_DB_PATH` and `NUSKHA_STATIC_DIR` control runtime storage locations. Instance-local storage can disappear after redeploy or restart.

See [deployment configuration](../DEPLOYMENT.md) and the [security plan](../SECURITY_PLAN.md) for privacy boundaries and hosting setup.

## Acceptance and verification

Run from the repository root after `make setup`:

```bash
make test-backend
make eval
```

Focused evidence lives in `backend/tests/test_data_integrity.py` and `backend/tests/test_safety_gate.py` under `nuskha-saathi/`. Check that:

- Every formulary row has required fields, valid AWaRe metadata, positive ceilings, and unique brand identity.
- `Augmntin` resolves and an unknown/ambiguous spelling returns no unsupported salt.
- ibuprofen + warfarin returns the cached high-severity excerpt with live lookups disabled.
- openFDA URL construction uses salts and rejects brand names.
- Resolver timing remains within the existing test's performance budget. Do not present a timing target as a measured result without running it.

The 30-case harness measures the deterministic engine; it does not measure handwriting accuracy, live-provider uptime, or clinical effectiveness. Dataset counts above were checked directly from the current JSON files; validation commands are repeatable acceptance steps, not a claim of a new test run.

## Scope boundary

Keep the local formulary, refusal rules, and interaction fallback usable without catalogue enrichment. If an optional lookup is unreliable, disable it rather than weakening the deterministic checks. Broader medicine coverage still requires evidence review; adding a brand is not the same as clinically validating it.
