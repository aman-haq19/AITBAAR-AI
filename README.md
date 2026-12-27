# AITBAAR AI

> *Every claim deserves a fair investigation.*

**AI-powered fraud investigation and reward claim verification agent** built with **Gemini (Vertex AI)** and **Google Cloud** for **GDG Peshawar BuildSprint 2026**.

- **Author:** Aman Ul Haq
- **Category:** Category 3 — AI Agents for Trust and Support
- **Challenge:** Example B — Claim Fraud Agent
- **Status:** Phase 5.7 complete & verified · Custom logo, dark mode, analytics & zoomable network · `35/35` pytest PASS · Live on Google Cloud Run
- **Live Public URL:** https://aitbaar-ai-595444179990.asia-south1.run.app *(Region: `asia-south1`)*

---

## Problem Statement

Automated reward programs often face two costly mistakes:
1. **Missing coordinated duplicate claims** when multiple accounts reuse the same purchase with reformatted receipts.
2. **Unfairly blocking genuine households** simply because family members share a phone number or residential address.

## Proposed Solution

**AITBAAR AI** combines deterministic financial/identity verification with **Gemini-powered multi-step tool calling** through Google Cloud Agent Platform (Vertex AI):
- Compares submitted receipts, settled merchant ledger records, and versioned offer clauses.
- Flags canonical transaction reuse across linked accounts **without accusing any account of proven fraud**.
- Clears genuine families sharing contact details when each purchase is distinct and verified.
- Handles ambiguous invoice collisions and **reinvestigates automatically when new branch-level evidence arrives**, retaining full before/after revision history.
- Enforces an **inclusive PKR 5,000 human review gate** server-side with override reason validation, stale revision protection (`409 Conflict`), and idempotency keys.

---

## Architecture

```mermaid
flowchart LR
    UI["React + TypeScript + Vite\nInvestigation Desk"] -->|X-Session-Id| API["FastAPI Server\n(backend/main.py)"]
    API --> Store["Isolated Per-Session Store\n(backend/storage.py)"]
    API --> Agent["Gemini Tool-Calling Adapter\n(Vertex AI + ADC)"]
    Agent --> Tools["Read-Only Evidence Tools\n(get_claims, lookup_transactions,\nget_offer_terms, find_related_claims)"]
    Tools --> Verifier["Deterministic Policy & Citation Engine\n(backend/domain/verifier.py)"]
    Agent -->|vertexai=True, ADC| Vertex["Google Cloud Agent Platform\n(gemini-3.5-flash-lite)"]
    Verifier --> Data["30 Synthetic Claims +\nActive Ledger + Offer Clauses"]
```

---

## Key Features & AI Agent Capabilities

- **Multi-step Gemini tool calling** via `google-genai` SDK and Vertex AI with Application Default Credentials (**no Gemini API key**).
- **Read-only tool boundary** — the agent cannot execute payouts, send messages, approve claims, or modify admin state.
- **Independent evidence sources** — claim receipts, merchant ledger, versioned offer policy (`OFFER-WINTER-2026`), and cross-claim link analysis.
- **Interactive Fraud Network** — SVG comparison graph contrasting the 3-account reuse triangle against the 4-member household cluster, paired with accessible edge tables.
- **Before & After Reinvestigation** — adding delayed merchant branch evidence for `C012` re-evaluates both `C011` and `C012`, clearing the collision while retaining Revision 1 and leaving unrelated claims untouched.
- **Human Review Center** — explicit confirmation step for simulated `Approve`, `Override with Reason`, and `Request Evidence` actions with full audit history.
- **Explainability & Grounding** — every citation resolves to a fetched record; fabricated transaction IDs in model notes are blocked server-side. No private chain-of-thought is displayed.
- **Multilingual RTL Support** — instant language switcher for **English (`LTR`)**, **Urdu (`اردو · RTL`)**, and **Pashto (`پښتو · RTL`)**.
- **AI Synthetic Receipt Scanner (`POST /api/receipts/scan`)** — multimodal Vertex AI extraction (allowlisted PNG/JPEG/WebP, max 2 MB, processed strictly in memory and never stored on disk).
- **Downloadable Investigation Report (`GET /api/export/report`)** — full session-scoped JSON audit export including stats, reuse groups, revisions, citations, review history, and tool activity.

---

## Official 30-Claim Synthetic Scenario

All data is **100% synthetic** (zero PII, integer PKR amounts, explicit `+05:00` PKT timestamps, no runtime answer flags or special-case claim IDs). Expected test outcomes live strictly in `tests/expected_outcomes.json` (excluded from the deployed image via `.dockerignore`).

| Claims | Count | Design | Verified Result |
| --- | ---: | --- | --- |
| `C001–C006` | 6 | 3 accounts (`ACC-R01`, `R02`, `R03`) reusing 3 transactions (`TXN-001`–`003`) with format variants | 1 reuse component, 6 claims `REVIEW` (HIGH conf.) |
| `C007–C010` | 4 | 4 family accounts sharing phone & address, 4 distinct valid transactions | 4 claims `CLEAR`, 0 reuse flags (policy `#C4`) |
| `C011–C012` | 2 | Same invoice number at one merchant; `C012` branch initially missing (deferred) | Initially `REVIEW`; after adding evidence both `CLEAR` (Rev 2) |
| `C013` | 1 | Unreadable receipt reference | `NEEDS_EVIDENCE` (LOW conf.) |
| `C014` | 1 | Valid purchase, requested reward **PKR 5,000** (inclusive gate) | `REVIEW` (`AWAITING_REVIEW`, policy `#C5`) |
| `C015` | 1 | Purchase date outside offer validity window | `INELIGIBLE` (citing `OFFER-WINTER-2026#C1`) |
| `C016–C030` | 15 | Ordinary eligible independent purchases below PKR 5,000 | 15 claims `CLEAR` |

---

## Technology Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons
- **Backend:** Python 3.10+, FastAPI, Uvicorn, Pydantic v2
- **AI:** Google Gen AI SDK (`google-genai`), Vertex AI (Agent Platform), Application Default Credentials (`gemini-3.5-flash-lite`)
- **Testing:** Pytest, FastAPI `TestClient`, TypeScript typecheck & Vite production build

---

## Local Setup & Development

### Windows PowerShell

```powershell
# 1. Create virtual environment & install backend dependencies
python -m venv .venv
.\.venv\Scripts\pip.exe install -r backend/requirements.txt

# 2. Install frontend deps & build bundle (use npm.cmd on Windows PowerShell)
Set-Location frontend
npm.cmd install
npm.cmd run typecheck
npm.cmd run build
Set-Location ..

# 3. Configure environment (optional — leave unset for local deterministic mode)
# Copy .env.example to .env and set GOOGLE_CLOUD_PROJECT to your credited project ID.

# 4. Run the unified local server (API + React SPA)
.\.venv\Scripts\uvicorn.exe backend.main:app --host 127.0.0.1 --port 8000
```

Open **http://127.0.0.1:8000**.

### Environment Variables (Placeholders Only)

| Variable | Description | Default |
| --- | --- | --- |
| `PORT` | Server port | `8000` |
| `AGENT_MODE` | `auto` \| `gemini` \| `local` | `auto` |
| `GOOGLE_GENAI_USE_ENTERPRISE` | Enable Vertex AI Agent Platform | `0` (`1` in cloud) |
| `GOOGLE_CLOUD_PROJECT` | Credited GCP Project ID | — |
| `GOOGLE_CLOUD_LOCATION` | Vertex AI location | `global` |
| `GEMINI_MODEL` | Verified Vertex AI model ID | `gemini-3.5-flash-lite` |
| `HIGH_VALUE_THRESHOLD_PKR` | Inclusive manual review gate | `5000` |

> Never use a `GEMINI_API_KEY`. Production calls use Vertex AI with Application Default Credentials.

---

## Actual Test Results (2026-12-27)

### Automated Tests (`.\.venv\Scripts\python.exe -m pytest -q`)
**Result:** `35 passed, 0 failed` (6.33s)
- Phase 1 (`D01–D05`, `A03`): Dataset contract, deferred evidence isolation, shuffled/renamed ID invariance, family fairness, PKR 4,999 / 5,000 / 5,001 boundary, citation validator — **PASS**
- Phase 2 (`A02`): Health/mode label, queue/investigate/case detail flow, Gemini multi-round tool loop test double, conditional invoice follow-up path, `max_tool_rounds` termination bound, ungrounded reference blocking, timeout propagation — **PASS**
- Phase 3 (`H01–H04`): `C011`/`C012` branch collision resolution with preserved Rev 1 history, override reason validation (`400`), stale revision protection (`409`), idempotency key deduplication, reopen on new evidence, cross-visitor session isolation — **PASS**
- Phase 5 (`Q01–Q03`, `X02–X03`): Prompt-injection inert-text resilience, JSON report export isolation, receipt scanner MIME/size validation & extraction double, bounded session eviction, claim-scoped grounding — **PASS**
- Phase 5.5 (Independent Audit Fixes): `PENDING`/`VOIDED` payment status checks, unrelated invoice mismatch conflict on canonical TXN, model verdict-word/clause/unscoped-TXN blocking, honest `live_no_tools` reporting, atomic review/idempotency conflict `409`, preserve approved state on unchanged rerun, evidence overwrite conflict `409`, image magic-byte check, `POST /api/receipts/compare` (`C001`/`C002`), full chronological JSON export without session credentials — **PASS**
- Phase 5.6 (UI Polish, Concurrency & Grounding): short `#C99` & imperative verdict blocking (`approve`/`reject`), per-session `mutation_lock` concurrent review tests (distinct keys -> 1x `200`, 3x `409`; same key -> 1x applied, 3x deduplicated), explicit deterministic recheck labeling on `C012` — **PASS**

### Browser E2E Verification (Playwright + Chrome)
- **Local (`http://127.0.0.1:8000`):** 11/11 workflows PASS (`0` console errors, `0` failed network requests).
- **Live Cloud Run (`https://aitbaar-ai-595444179990.asia-south1.run.app`):** 11/11 workflows PASS (`0` console errors, `0` failed network requests), including live `Vertex AI Gemini · Live tool calling` batch run (5 read-only tool calls), `C012` reinvestigation (`REVIEW -> CLEAR`), interactive SVG fraud network, `C014` approval confirmation gate, and mobile `390x844` layout.

### Live Vertex AI Gemini Verification (`A04`)
- **Project:** `gdp-event-ofxuwf` · **Location:** `global` · **Auth:** Application Default Credentials
- **Model verified:** `gemini-3.5-flash-lite`
- **Observed outcome:** Multi-step function calling executed 5 read-only tool events (`get_claims`, `lookup_transactions`, `get_offer_terms`, `find_related_claims` x2) with `0` errors on `C001, C002, C007`, correctly grounding `C001=REVIEW` (`TXN-001`, `#C3`) and `C007=CLEAR` (`TXN-004`, `#C4`).

### Issues Encountered & Fixed
1. **PowerShell execution policy blocks `npm.ps1`:** Resolved by using `npm.cmd`.
2. **Pytest `ModuleNotFoundError: backend`:** Added `pytest.ini` with `pythonpath = .`.
3. **Vertex AI `gemini-2.5-flash` returned `404 NOT_FOUND` on `global`:** Listed available publisher models and switched default to verified `gemini-3.5-flash-lite`. Preserved model `candidates[0].content` turns in `gemini_adapter.py` for multi-turn tool calling compatibility.

---

## Google Cloud Deployment (Phase 4 — LIVE)

Deployed to Google Cloud Run (`gdp-event-ofxuwf`, `asia-south1`, `min-instances=0`, `max-instances=2`, `512Mi`, `1 vCPU`) using the multi-stage `Dockerfile`:

- **Service URL:** https://aitbaar-ai-595444179990.asia-south1.run.app
- **Revision:** `aitbaar-ai-00001-k9z` (100% traffic)
- **Health endpoint:** `/api/health` returns `mode=gemini`, `gemini_model=gemini-3.5-flash-lite`, `gemini_configured=true`

```sh
gcloud run deploy aitbaar-ai --source . --region asia-south1 --project gdp-event-ofxuwf --allow-unauthenticated --min-instances 0 --max-instances 2 --memory 512Mi --cpu 1 --set-env-vars GOOGLE_GENAI_USE_ENTERPRISE=1,GOOGLE_CLOUD_PROJECT=gdp-event-ofxuwf,GOOGLE_CLOUD_LOCATION=global,GEMINI_MODEL=gemini-3.5-flash-lite,AGENT_MODE=gemini
```

---

## Honest Limitations

- In-memory per-session storage is used for the local demo (not yet backed by persistent database storage across Cloud Run container restarts).
- All reviews, approvals, and overrides are **simulated** — no real payouts, messages, or account sanctions occur.
- Interactive manual visual checks in browser (`U01`, `U02`, `X01`) and public Cloud Run deployment (`C01–C04`) are still pending.

## Security & Privacy

- Zero real customer data, phone numbers, addresses, or receipts.
- No API keys or service-account keys committed; `.env`, `evidence_private/`, screenshots, `.venv/`, and `node_modules/` are excluded by `.gitignore`.
- Test-only truth (`tests/expected_outcomes.json`) is excluded from container builds by `.dockerignore`.

## Acknowledgements

- [FastAPI](https://fastapi.tiangolo.com/), [Uvicorn](https://www.uvicorn.org/), [Pydantic](https://docs.pydantic.dev/)
- [Google Gen AI SDK (`google-genai`)](https://github.com/googleapis/python-genai)
- [React](https://react.dev/), [Vite](https://vite.dev/), [Tailwind CSS](https://tailwindcss.com/), [Lucide Icons](https://lucide.dev/)
- [pytest](https://pytest.org/)

---

**Author:** Aman Ul Haq · GDG Peshawar BuildSprint 2026
