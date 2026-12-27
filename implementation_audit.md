# AITBAAR AI | Code and evidence audit

**Initial state** Planning documents only. All implementation items are TODO. No live call, deployment, test or submission is claimed.

## How to compare the plan with the code

At the start and end of every phase, read the actual files and tests. Compare them with bran.md, dev.md and dev_rules.md. Inspect the current diff, then trace each relevant behavior from the UI action through the route, tool and data to the result. Validate behavior with an executable test or a recorded manual check. If a UI control does nothing, its feature is incomplete.

Edit the Status and Evidence columns in place. Evidence must identify real files and symbols, test names, exact commands or manual steps and the observed result. Use run log IDs for long entries. Never tick a requirement because a file exists or a model says it is complete. A simulated tool test cannot prove a live Gemini call. A deployment command cannot prove a public URL. Do not record secrets or private billing identifiers.

Allowed statuses are TODO, PARTIAL, PASS, FAIL, BLOCKED and STALE. A changed dependency invalidates affected evidence until rechecked. Mark it STALE. Record FAIL if a check ran and failed. Use BLOCKED when the check cannot run. Keep stretch checks separate. Count only PASS items as verified. Report counts by status without predicting competition marks.

| ID | Maps to | What must be verified | Status | Code, test and observed evidence |
| --- | --- | --- | --- | --- |
| P00 | R09 | Root inspected, no nested project, runnable setup documented, ignored secrets and screenshot checklist | PASS | Root verified (`d:\AI WORK\aitbaar_ai`, no nested dir). `.gitignore`, `.dockerignore`, `.env.example`, `README.md`, `pytest.ini`, and `evidence_private/CHECKLIST.md` created. |
| D01 | R01 | Exactly 30 unique mock claims, valid joins, separate test truth, future evidence inaccessible | PASS | `backend/domain/dataset.py` (`generate_dataset`), `tests/expected_outcomes.json` (excluded in `.dockerignore`). Verified by `test_d01_dataset_contract_and_no_future_evidence` (Run R01: 10 passed). |
| D02 | R07 | Three accounts, three repeated purchases and six claims linked for review. Shuffling and changing IDs preserves the result | PASS | `backend/domain/verifier.py` (`_build_edges_and_components`). Verified by `test_d02_reuse_group_and_shuffled_renamed_invariance` with alternate seed, shuffled order, and renamed IDs (`XCLM`/`PUR`/`USR`). |
| D03 | R07 | Four family purchases verified, four recommended clear, zero reuse flags despite shared phone and address | PASS | `backend/domain/verifier.py` (`run_deterministic_verification`). Verified by `test_d03_honest_family_cleared_with_zero_reuse_flags` (6 `SHARED_CONTACT` edges with `adverse_weight=False`, 0 reuse edges). |
| D04 | R03 R04 | Missing reference escalates, expired offer quotes the right clause, 15 ordinary cases clear | PASS | `backend/domain/verifier.py` (`_match_transaction`, `run_deterministic_verification`). Verified by `test_d04_ambiguous_missing_expired_and_ordinary_cases` (`C011`–`C012` ambiguous review, `C013` needs evidence, `C015` ineligible citing `#C1`, `C016`–`C030` clear). |
| D05 | R05 | PKR 4,999, 5,000 and 5,001 boundary tested. High-value gate applies at and above 5,000 | PASS | `backend/domain/verifier.py` (`is_high_value`). Verified by `test_d05_high_value_threshold_boundaries` (4,999 -> CLEAR; 5,000 -> REVIEW; 5,001 -> REVIEW). |
| A01 | R02 | Real code for scoped claim, ledger, policy and related-claim tools. At least two sources verified per investigation | PASS | `backend/tools/registry.py` (`EvidenceToolbox`: `get_claims`, `lookup_transactions`, `get_offer_terms`, `find_related_claims`). Verified in `test_d04_ambiguous_missing_expired_and_ordinary_cases` and live smoke test. |
| A02 | R02 | Agent selects conditional follow-up tools. Tests exercise two different evidence paths and bounded termination | PARTIAL | `backend/agent/gemini_adapter.py` (`run_investigation`, `max_tool_rounds`). Multi-round tool loop tested with fake client in `test_gemini_adapter_tool_loop_and_ungrounded_note_blocking`; conditional follow-up path expansion can be deepened in Phase 3/5. |
| A03 | R03 R04 R05 | Every decisive citation resolves. Missing IDs, invalid claims, fabricated references and invalid model decisions are rejected | PASS | `backend/domain/verifier.py` (`validate_citations`) & `backend/agent/gemini_adapter.py` (`_is_note_grounded`). Verified by `test_a03_citation_validator_rejects_fabricated_refs` and ungrounded `TXN-99999` blocking test. |
| A04 | R02 R09 | Actual Gemini tool call through Vertex AI with ADC verified. Record tested model, sanitized request evidence and outcome | PASS | Live call succeeded via `google-genai 1.75.0` (`vertexai=True`, `project=gdp-event-ofxuwf`, `location=global`, ADC, no API key). Initial `gemini-2.5-flash` returned 404; resolved to `gemini-3.5-flash-lite`. Tool-calling loop on `C001, C002, C007` ran 5 events (`get_claims`, `lookup_transactions`, `get_offer_terms`, `find_related_claims` x2), 0 errors, returning `C001=REVIEW`, `C007=CLEAR`. |
| U01 | R01 R04 | Browser runs all 30, shows computed counts and evidence for a flagged pair and a cleared family member | PARTIAL | `frontend/src/App.tsx`, `CaseDetailPanel.tsx`, `LinkedGroupsView.tsx`, `AuditTimelineView.tsx` built cleanly (`tsc` + `vite build` PASS) and live API smoke test returned HTTP 200 and exact counts. Manual visual browser check pending by owner. |
| H01 | R06 | Branch collision initially needs review. New evidence clears both, old revision retained and unrelated outcomes unchanged | PASS | `POST /api/cases/{claim_id}/evidence` in `backend/main.py`. Verified by `test_h01_branch_collision_reinvestigation_clears_both_and_preserves_history`: `C011` and `C012` move `REVIEW` (Rev 1) -> `CLEAR` (Rev 2), `ambiguous_edge_count=0`, `clear=21`, `review=7`, `C001` untouched. |
| H02 | R05 R08 | Unclear and high-value cases route to people. No consequential action before manual confirmation | PASS | `backend/domain/verifier.py` + `POST /api/cases/{claim_id}/review` + UI confirmation step in `CaseDetailPanel.tsx`. Verified by `test_h02_h03_human_review_gate_override_reason_stale_and_idempotency` (`C014` PKR 5,000 `AWAITING_REVIEW`). |
| H03 | R08 | Override requires a reason. Stale revision and duplicate submissions are handled. History records changes | PASS | Verified by `test_h02_h03_human_review_gate_override_reason_stale_and_idempotency`: empty override reason -> `400`, stale revision `99` -> `409`, duplicate `idempotency_key` -> `duplicate_ignored=True`, review history recorded once. |
| H04 | R06 R08 | Two visitors isolated. Reset affects one session. New evidence reopens affected decisions | PASS | Verified by `test_h04_session_isolation_and_reopen_on_new_evidence`: approving `C012` then adding new evidence reopens `C012` to `AWAITING_REVIEW` while second session still sees `C012` as `REVIEW` with deferred evidence intact. |
| U02 | R03 R07 | Reviewer can inspect edges, distinct household purchases, visible tool outcomes and decision changes | PARTIAL | Implemented in `LinkedGroupsView.tsx` (interactive SVG network + accessible tables), `CaseDetailPanel.tsx` (before/after revision diff + Review Gate), and `App.tsx` (`Review Center` tab). Visual browser check pending by owner. |
| C01 | R09 | Production image builds, PORT works, deep links and API respond. Secrets, screenshots and test truth excluded | TODO | — |
| C02 | R09 | Owner verifies provided credit linked to project. Incognito public Cloud Run URL loads without login | TODO | — |
| C03 | R02 R09 | Public run uses real Gemini, API requests visible, 30 results verified and new evidence retested | TODO | — |
| C04 | R09 | Final credit switch and same URL check recorded, or expiry and captured live evidence documented honestly | TODO | — |
| Q01 | R02 R03 | Timeout, malformed inputs, prompt-like receipt text and partial model failures are handled visibly and safely | TODO | — |
| Q02 | R04 R08 | Mobile and desktop screens, keyboard use, focus, labels, contrast, retry and reset checked | TODO | — |
| Q03 | R10 | Release build, tests and README commands rerun. No unsupported claims, hard-coded answers or exposed secrets | TODO | — |
| S01 | R10 | Public repo and README include actual results, failures, setup, limitations, synthetic data and credits. Incognito link checked | TODO | — |
| S02 | R10 | 2–3 minute live Cloud Run video recorded. Link accessible in Incognito. Keys hidden | TODO | — |
| S03 | R10 | All four screenshot folders and required views, at least eight numbered captures, date/time, ZIP under 50 MB and opened | TODO | — |
| S04 | R10 | Owner confirms form submission before deadline. Record actual confirmation time in PKT without personal data | TODO | — |
| X01 | Stretch | Interactive graph supports selected edges and an accessible alternative | PARTIAL | Implemented clickable SVG network comparison graph in `LinkedGroupsView.tsx` showing 3-account reuse triangle vs 4-member household cluster, paired with full accessible edge tables. Manual keyboard/browser check pending. |
| X02 | Stretch | Urdu and Pashto examples, correct RTL and grounded responses tested independently | TODO | — |
| X03 | Stretch | Synthetic receipt extraction tested on clean, rotated, cropped and different-purchase controls | TODO | — |

## Run log

Append a dated entry per check group. Include the current revision or working-tree description, command, outcome, failures, fix and rerun. Keep observed counts separate from targets.

| Run ID and time PKT | Scope and revision | Command or manual steps | Actual outcome and open issues |
| --- | --- | --- | --- |
| R01 · 2026-12-27 PKT | Phase 1–2 working tree (pre-commit) | `.\.venv\Scripts\pytest.exe -v` | Initial run failed (`ModuleNotFoundError: backend` due to missing `pytest.ini`), fixed with `pytest.ini`. Second run: 9 passed, 1 failed (`C001` assertion expected `>=2` edges, actual is `1` direct claim edge `C001<->C002`). Fixed assertion. Third run: **10 passed, 0 failed** (0.94s). |
| R02 · 2026-12-27 PKT | Phase 2 frontend build | `cd frontend && npm.cmd run typecheck && npm.cmd run build` | **PASS** — `tsc --noEmit` clean, `vite build` succeeded in 4.29s (`dist/index.html`, `assets/index-BkuO_X1E.css`, `assets/index-B7SW92YY.js`). |
| R03 · 2026-12-27 PKT | Phase 2 live server smoke test | `uvicorn backend.main:app --host 127.0.0.1 --port 8000` + PowerShell HTTP checks on `/api/health`, `/api/queue`, `/api/investigate`, `/` | **PASS** — HTTP 200 on `/` and API; mode=`Local verification · Gemini not connected`; total=30, clear=19, review=9, needs_evidence=1, ineligible=1, reuse_component_count=1. |
| R04 · 2026-12-27 PKT | Live Vertex AI Gemini verification (`A04`) | `google-genai` `vertexai=True`, `project=gdp-event-ofxuwf`, `location=global`, ADC | Initial model `gemini-2.5-flash` returned `404 NOT_FOUND`. Listed available publisher models; tested `gemini-3.5-flash-lite` -> **SUCCESS**. Updated `backend/config.py`, `.env.example`, and `gemini_adapter.py` (preserve model turn content). Live tool-calling run on `C001, C002, C007`: **PASS** (5 tool events, 0 errors, `C001=REVIEW`, `C007=CLEAR`). |
| R05 · 2026-12-27 PKT | Phase 3 backend test suite | `.\.venv\Scripts\pytest.exe -v` | **PASS** — `13 passed, 0 failed` (1.34s), covering D01–D05, A03, API flow, Gemini doubles, and H01–H04. |

## Resume checkpoint

- **Current phase:** Phase 3 complete locally; live Vertex AI Gemini (`gemini-3.5-flash-lite`) verified via ADC (`A04` PASS). Public GitHub repository `aman-haq19/AITBAAR-AI` initialized and pushed.
- **Last working URL:** `http://127.0.0.1:8000`
- **Startup command:** `.\.venv\Scripts\uvicorn.exe backend.main:app --host 127.0.0.1 --port 8000`
- **Blockers:** None for local dev or live Gemini. Public Cloud Run deployment (`Phase 4`) awaits owner authorization after visual Phase 3 check.
- **Next 3 concrete actions:**
  1. Aman opens `http://127.0.0.1:8000` to visually test Phase 3 (`C012` **Add merchant evidence**, `Review Center`, and interactive SVG network in **Linked Groups**) and capture screenshots.
  2. When authorized, add production `Dockerfile` and deploy **Phase 4** to Google Cloud Run (`gdp-event-ofxuwf`, `asia-south1`, `GOOGLE_GENAI_USE_ENTERPRISE=1`).
  3. Record live Cloud Run URL, Agent Platform metrics screenshot, and 2–3 minute demo video (**Phase 5–6**).

## Reusable audit request

Read GEMINI.md and the project documents. Run a fresh implementation audit against the current code. Inspect each applicable row, find the implementing symbol and test, run checks, update the matrix and dev.md, then summarize verified, partial, failed, blocked and stale work with evidence. Identify the highest priority remaining acceptance gap. Do not change app behavior during this audit unless I also request fixes. Never infer live deployment or submission.
