# AITBAAR AI — Phase 5.7 Implementation Plan

**Owner:** Aman Ul Haq · **Event:** BuildSprint 2026 · **Category:** Category 3, Example B  
**Baseline commit:** `b79a8ab54edc3dddccb01f936dd14cde50e5666e`  
**Rollback Cloud Run revision:** `aitbaar-ai-00004-lmm`  
**Production URL:** https://aitbaar-ai-595444179990.asia-south1.run.app

## 1. Existing Design Weaknesses Identified
1. **Generic Shield Icon:** Sidebar uses a stock Lucide `Shield` icon rather than an original brand identity + favicon.
2. **Startup Loader:** Initial splash screen uses a plain wordmark + generic progress bar with no custom animated shield or real initialization stages.
3. **No Dark Theme:** Only light mode is supported.
4. **No Compact Data Visualization:** Judges have to read 6 numbers individually without an at-a-glance Claim Outcome Distribution donut chart or Review Workflow bar.
5. **Network Graph Controls:** SVG comparison graph is clickable, but lacks zoom/reset controls.
6. **Non-Interactive Metric Cards:** Clicking `Clear`, `Review recommended`, `Needs Evidence`, `Ineligible`, or `Reuse Groups` does not filter or jump directly to those views.
7. **Collapsible Sidebar & Overflow Cleanliness:** Desktop sidebar is fixed width; top bar wraps awkwardly at intermediate widths.
8. **Partial RTL / Dark-mode polish:** Several detail-panel headers, scanner strings, and modal surfaces still need consistent theme variables and dark-mode contrast tuning.

## 2. Proposed Improvements
- **Custom Vector Brand Identity:** `frontend/public/favicon.svg` + `BrandLogo.tsx` (shield + checkmark + connected evidence nodes + abstract A; full, compact, light/dark, and animated loader variants).
- **CSS Variable Design System + Complete Dark Mode:** `:root` & `[data-theme="dark"]` tokens (`#0F766E` / `#0B3B3A` / `#14B8A6` light; `#091614` / `#102421` / `#17312D` / `#2DD4BF` dark), no-flash inline script in `index.html`, persisted in `localStorage` with system-preference fallback.
- **Branded Animated Initial Page Loader:** `StartupLoader` with SVG shield-draw animation, real initialization stages, tagline (*"Every claim deserves a fair investigation."*), zero artificial delay, retry recovery on failure, and `prefers-reduced-motion` support.
- **Interactive Metric Cards:** Clickable cards with active filter state & smooth keyboard focus (`Clear` -> filter cleared, `Review Recommended` -> filter review, `Needs Evidence` -> filter needs evidence, `Ineligible` -> filter ineligible, `Reuse Groups` -> open Linked Groups).
- **Compact Analytics Section (Real Data Only):** Collapsible **Claim Outcome Distribution** SVG donut chart + **Review Workflow Summary** bars + **Evidence Relationship Summary**, updating dynamically from live API data, dark-mode & RTL ready, click-to-filter, zero fabricated trends.
- **Enhanced Linked Groups Network Graph:** Zoom in (`+`), zoom out (`-`), reset (`100%`), pan-ready viewport, clear legend, and prominent fairness banner (*"Shared household contact alone is not evidence of abuse."*).
- **Collapsible Desktop Sidebar + Polished Top Bar:** Smooth toggle for desktop reviewers who want maximum width for side-by-side Receipt vs. Merchant Ledger inspection.
- **Refined Case Detail, Scanner & Timeline Polish:** Complete dark-mode styling, clean microinteractions (`150ms`–`300ms`), and accessible focus management.

## 3. Files Requiring Modification
- `frontend/public/favicon.svg` (new)
- `frontend/index.html` (favicon, no-flash dark theme script)
- `frontend/src/components/BrandLogo.tsx` (new)
- `frontend/src/components/AnalyticsPanel.tsx` (new)
- `frontend/src/components/Progress.tsx` (upgrade to use custom animated `BrandLogo`)
- `frontend/src/components/LinkedGroupsView.tsx` (zoom/reset controls, fairness banner, dark-mode colors)
- `frontend/src/components/CaseDetailPanel.tsx` (dark-mode tokens, citation jump-to-offer/edge highlight)
- `frontend/src/components/AuditTimelineView.tsx` (tool filter chips, dark-mode tokens)
- `frontend/src/components/ReceiptScannerModal.tsx` (drag-and-drop visual state, reset button, dark-mode tokens)
- `frontend/src/components/Badges.tsx` (dark-mode accessible contrast)
- `frontend/src/index.css` (full CSS variable light/dark design system, animations, reduced motion)
- `frontend/src/i18n.ts` (analytics, theme, collapse, scanner & graph labels in EN/UR/PS)
- `frontend/src/App.tsx` (theme toggle, collapsible sidebar, clickable metrics, analytics panel, keyboard & mobile polish)

## 4. Regression Risks & Mitigations
- **Risk:** Breaking cross-case confirmation isolation (`C014->C013`). **Mitigation:** Do not alter `pendingDraft` lifecycle logic; verify explicitly in Playwright.
- **Risk:** Breaking dark mode readability or contrast. **Mitigation:** Use semantic CSS tokens across every component and capture dedicated dark-mode desktop & network screenshots.
- **Risk:** Breaking RTL layout (`ur`/`ps`). **Mitigation:** Keep logical properties (`ps-*`, `pe-*`, `ms-*`, `border-inline-start`) and `unicode-bidi: isolate` on `.font-mono`.
- **Risk:** Introducing ungrounded AI claims or fake progress percentages. **Mitigation:** Zero backend changes to deterministic verifier or grounding guards; keep honest indeterminate timer in `Progress.tsx`.

## 5. Acceptance Criteria
- `35/35` existing backend tests pass (`.\.venv\Scripts\python.exe -m pytest -v`).
- `npm.cmd run typecheck && npm.cmd run build` pass with zero errors.
- Playwright verifies light mode, dark mode, theme persistence, Urdu RTL, Pashto RTL, clickable metric cards, analytics charts, network zoom/reset, `C012` before/after (`21 Clear / 7 Review / 9 Awaiting`), `C014->C013` isolation, mobile `360px` & `390px` (0 overflow), `0` console errors, `0` failed requests.
- Private screenshots saved in `evidence_private/BuildSprint_AmanUlHaq_Category3/4-app/phase57/`.
- Clean commits pushed to `origin/main` (SHA verified) and deployed to Cloud Run (`aitbaar-ai`, `asia-south1`, `gdp-event-ofxuwf`, `min-instances=0`).
