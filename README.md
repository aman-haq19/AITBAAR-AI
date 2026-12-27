# AITBAAR AI

> *Every claim deserves a fair investigation.*

**AI-powered reward claim fraud investigation agent** built with **Gemini (Vertex AI)** and **Google Cloud** for **GDG Peshawar BuildSprint 2026**.

- **Developer:** Aman Ul Haq
- **Competition:** GDG Peshawar BuildSprint 2026
- **Category:** Category 3 — AI Agents for Trust and Support
- **Challenge:** Example B — Claim Fraud Agent
- **Live Public URL:** https://aitbaar-ai-595444179990.asia-south1.run.app
- **Public Repository:** https://github.com/aman-haq19/AITBAAR-AI
- **Deployment Region:** `asia-south1` (GCP Project: `gdp-event-ofxuwf`, Model: `gemini-3.5-flash-lite` on `global`)

---

## Problem Statement

Automated reward programs frequently make two costly mistakes:
1. **Missing coordinated duplicate claims** when multiple accounts reuse the same purchase with reformatted receipts.
2. **Unfairly blocking genuine households** simply because family members share a phone number or residential address.

## Proposed Solution

**AITBAAR AI** pairs deterministic financial/identity verification with **Gemini multi-step tool calling** on Google Cloud Agent Platform (Vertex AI):
- Compares submitted receipts, settled merchant ledger records, and versioned offer clauses.
- Flags canonical purchase reuse across linked accounts **without accusing any account of proven fraud**.
- Clears genuine families sharing contact details when each purchase is distinct and verified (`OFFER-WINTER-2026#C4`).
- Resolves ambiguous invoice collisions and **reinvestigates automatically when new branch-level evidence arrives**, retaining full before/after revision history.
- Enforces an **inclusive PKR 5,000 human-in-the-loop review gate** server-side with override reason validation (`400`), stale revision / idempotency conflict protection (`409`), and per-session concurrency locks.

---

## Architecture

```mermaid
flowchart LR
    UI["React + TypeScript + Vite\nLight/Dark · EN / اردو / پښتو"] -->|X-Session-Id| API["FastAPI Server\n(backend/main.py)"]
    API --> Store["Isolated Per-Session Store\n(mutation_lock · max 200)"]
    API --> Agent["Gemini Tool-Calling Adapter\n(Vertex AI + ADC)"]
    Agent --> Tools["Read-Only Evidence Tools\n(get_claims, lookup_transactions,\nget_offer_terms, find_related_claims)"]
    Tools --> Verifier["Deterministic Policy & Citation Engine\n(backend/domain/verifier.py)"]
    Agent -->|vertexai=True, ADC| Vertex["Google Cloud Agent Platform\n(gemini-3.5-flash-lite)"]
    Verifier --> Data["30 Synthetic Claims +\nActive Ledger + Offer Clauses"]
```

---

## Key Features

- **Custom Brand Identity & Accessible UI:** Original geometric shield-`A`-checkmark vector logo (`BrandLogo.tsx`, `favicon.svg`), animated SVG startup loader & real elapsed-time investigation progress card (`Progress.tsx`), and full **light/dark mode** with zero-flash persistence.
- **Native Gemini Tool Calling (Vertex AI + ADC):** Server-only calls via `google-genai` SDK (**no Gemini API key**). Read-only tool boundary prevents any unauthorized payment, message, or approval action.
- **Strict Grounding & Provenance:** Separates authoritative deterministic assessment (`summary`) from validated model observations (`agent_explanation`). Blocks final-verdict words (`approved`, `rejected`, `approve`, `reject`), fabricated clauses (`#C99`), unscoped cross-claim `TXN-` IDs, and family blame. Timeline cleanly separates `Model Tool Call`, `Deterministic Check`, `Evidence Update`, and `Human Action`.
- **Interactive Analytics & Clickable Metrics:** Collapsible SVG **Claim Outcome Distribution** donut chart, **Review Workflow Summary** bars, and **Evidence Relationships** panel — 100% driven by live session data.
- **Zoomable Relationship Network:** Interactive SVG graph (`70%–160%` zoom + reset) contrasting the 3-account reuse triangle against the 4-member household cluster, paired with accessible edge tables and a clear fairness notice.
- **Human-in-the-Loop Review Center:** Draft confirmations bound strictly to `(claimId, revision)` — switching claims (`C014 -> C013`) clears drafts safely.
- **Multilingual RTL Support:** Instant switching between **English (`LTR`)**, **Urdu (`اردو · RTL`)**, and **Pashto (`پښتو · RTL`)** with `Noto Sans Arabic` and bidi-isolated IDs/amounts.
- **Synthetic Receipt Scanner & Comparison:** In-memory multimodal extraction (`POST /api/receipts/scan`, PNG/JPEG/WebP, magic-byte validation, max 2 MB, never stored on disk) + read-only `POST /api/receipts/compare`.
- **Downloadable Investigation Report:** Full chronological JSON snapshot (`GET /api/export/report`) with `assessment_history`, `provenance`, `activity_timeline`, and zero reusable session credentials.

---

## Official 30-Claim Test Scenario (Category 3, Example B)

All data is **100% synthetic** (zero PII, integer PKR amounts, explicit `+05:00` PKT timestamps, no runtime answer flags or special-case claim IDs). Expected test values reside strictly in `tests/expected_outcomes.json` (excluded from the container build via `.dockerignore`).

| Claims | Count | Design | Initial Result | After `C012` Evidence |
| --- | ---: | --- | --- | --- |
| `C001–C006` | 6 | 3 accounts (`ACC-R01`, `R02`, `R03`) reusing 3 transactions (`TXN-001`–`003`) with format variants | `REVIEW` (1 reuse group, 3 txns) | Unchanged (`REVIEW`) |
| `C007–C010` | 4 | 4 family accounts sharing phone & address, 4 distinct valid transactions | `CLEAR` (0 reuse flags, `#C4`) | Unchanged (`CLEAR`) |
| `C011–C012` | 2 | Same invoice at one merchant; `C012` branch initially missing (deferred) | `REVIEW` (ambiguous collision) | **`CLEAR`** (Rev 2, `TXN-009` confirmed) |
| `C013` | 1 | Unreadable receipt reference | `NEEDS_EVIDENCE` (LOW conf.) | Unchanged (`NEEDS_EVIDENCE`) |
| `C014` | 1 | Valid purchase, requested reward **PKR 5,000** (inclusive gate) | `REVIEW` (`AWAITING_REVIEW`, `#C5`) | Unchanged (`REVIEW`) |
| `C015` | 1 | Purchase date outside offer validity window | `INELIGIBLE` (citing `#C1`) | Unchanged (`INELIGIBLE`) |
| `C016–C030` | 15 | Ordinary eligible independent purchases below PKR 5,000 | `CLEAR` | Unchanged (`CLEAR`) |

**Totals:** Initial = **19 Clear / 9 Review / 1 Needs Evidence / 1 Ineligible** (`11 awaiting human action`).  
After `C012` merchant evidence = **21 Clear / 7 Review / 1 Needs Evidence / 1 Ineligible** (`9 awaiting human action` before human decisions).

---

## Local Setup & Development

### Windows PowerShell

```powershell
# 1. Create virtual environment & install backend dependencies
python -m venv .venv
.\.venv\Scripts\pip.exe install -r backend/requirements.txt

# 2. Install frontend dependencies & build (use npm.cmd on Windows PowerShell)
Set-Location frontend
npm.cmd ci
npm.cmd run typecheck
npm.cmd run build
Set-Location ..

# 3. Run the unified local server (API + React SPA)
.\.venv\Scripts\uvicorn.exe backend.main:app --host 127.0.0.1 --port 8000
```

Open **http://127.0.0.1:8000**. (Copy `.env.example` to `.env` to configure `GOOGLE_CLOUD_PROJECT` and `GOOGLE_CLOUD_LOCATION`.)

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

## Automated Verification & Live Results

### Backend (`.\.venv\Scripts\python.exe -m pytest -q`)
**Result:** **`35 passed, 0 failed`**
- **Phase 1 (`D01–D05`, `A03`):** 30-claim contract, deferred evidence isolation, shuffled/renamed ID invariance, family fairness, PKR 4,999 / 5,000 / 5,001 boundary, citation rejection — **PASS**
- **Phase 2 (`A02`):** API flow, session isolation, Gemini tool-calling doubles, conditional invoice follow-up, `max_tool_rounds` termination, timeout propagation — **PASS**
- **Phase 3 (`H01–H04`):** `C011`/`C012` collision clearing with Rev 1 retained, override reason (`400`), stale revision (`409`), idempotency deduplication, reopen on new evidence — **PASS**
- **Phase 5 (`Q01–Q03`, `X02–X03`):** Prompt-injection inert text, JSON report export isolation, receipt scanner validation & double, bounded session eviction — **PASS**
- **Phase 5.5 (Audit Fixes):** `PENDING`/`VOIDED` eligibility, invoice mismatch conflict, verdict/clause/unscoped-TXN blocking, honest `live_no_tools` status, atomic review & idempotency conflicts (`409`), evidence overwrite guard (`409`), image magic-byte check, `POST /api/receipts/compare`, full chronological JSON export without session IDs — **PASS**
- **Phase 5.6 (Concurrency & Grounding):** Short `#C99` & imperative verdict blocking, concurrent review locking (`mutation_lock`: distinct keys -> 1× `200` / 3× `409`; same key -> 1× applied / 3× deduplicated), deterministic recheck labeling — **PASS**

### Frontend (`cd frontend; npm.cmd run typecheck; npm.cmd run build`)
**Result:** **PASS** (0 TypeScript or bundler errors)

### Live Production Playwright Verification
- **Live Gemini tool calling:** `Claims checked · 30 / Model calls · 4 / Server checks · 0` (`gemini-3.5-flash-lite`, 0 errors)
- **Cross-case confirmation isolation (`C014 -> C013`):** `CROSS_CASE_CONFIRM_COUNT: 0` (**PASS**)
- **Multi-viewport horizontal overflow:** `1440px: 0px`, `768px: 0px`, `390px: 0px`, `360px: 0px` (**PASS**)
- **Console / Network errors:** `0` / `0` (**PASS**)

---

## Google Cloud Deployment

Deployed as a single containerized service on Google Cloud Run (`min-instances=0`, `max-instances=2`, `512Mi`, `1 vCPU`) using the multi-stage `Dockerfile`:

- **Service:** `aitbaar-ai` (`gdp-event-ofxuwf`, `asia-south1`)
- **Public URL:** https://aitbaar-ai-595444179990.asia-south1.run.app
- **Model:** `gemini-3.5-flash-lite` (`GOOGLE_CLOUD_LOCATION=global`, `GOOGLE_GENAI_USE_ENTERPRISE=1`, ADC)

---

## Known Limitations

- **Process-local session store:** In-memory store (`max_sessions=200`) does not persist across Cloud Run container cold starts or multi-instance scaling without an external durable database (not provisioned to avoid additional paid infrastructure).
- **Simulated actions:** All approvals, overrides, and evidence requests are simulated with no real payouts, messages, or sanctions.
- **Deterministic reinvestigation:** `C012` delayed evidence rechecks execute through the deterministic rules engine and are explicitly labeled `Local verification · Rules-based reinvestigation`.
- **Native-speaker review:** Urdu and Pashto translations should be reviewed by native speakers before real-world production use.

## Open-Source Acknowledgements

- [FastAPI](https://fastapi.tiangolo.com/), [Uvicorn](https://www.uvicorn.org/), [Pydantic](https://docs.pydantic.dev/)
- [Google Gen AI SDK (`google-genai`)](https://github.com/googleapis/python-genai)
- [React](https://react.dev/), [Vite](https://vite.dev/), [Tailwind CSS](https://tailwindcss.com/), [Lucide Icons](https://lucide.dev/)
- [pytest](https://pytest.org/), [Playwright](https://playwright.dev/)

---

**Author:** Aman Ul Haq · GDG Peshawar BuildSprint 2026 · Category 3, Example B
