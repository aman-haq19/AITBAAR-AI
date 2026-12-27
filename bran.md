# AITBAAR AI | Product brief and decision log

**Owner** Aman Ul Haq · **Event** GDG Peshawar BuildSprint 2026 · **Category 3** AI Agents for Trust and Support · **Example B** Claim Fraud Agent

## Product promise

A support reviewer can investigate 30 mock reward claims, find accounts reusing the same purchases, and clear a genuine family whose members share contact details. Every recommendation links to a specific record. New evidence can change an earlier decision, and the operator remains in control.

**Proposed two-sentence submission description**

AITBAAR AI helps support teams investigate reward claims by comparing receipts, merchant records and offer terms. It flags repeat use of a purchase, explains why a family sharing contact details can be cleared, and revises its recommendations when new evidence arrives.

## The reviewer journey

1. Open the live URL without a login. See a clearly labelled synthetic demo with 30 claims. Select **Investigate 30 claims**. Display real progress, the actual number checked and any errors.
2. Inspect the linked group. Select a graph edge to see the exact pair of receipts and the matching merchant transaction. Show the difference between sharing a contact and reusing a purchase.
3. Inspect the cleared family. Reveal four different purchases, the common contact and the reason the contact alone carries no adverse weight.
4. Open an uncertain case. Click **Add merchant evidence**. Run a new investigation on the same case. Show the previous decision, new evidence, revised decision and explanation side by side.
5. Review a high-value case. A human can approve a simulated recommendation, override with a reason, or request more evidence. Preserve history. Reset only this demo session.

## What the event requires

| Ref | Required behavior | How the judge can observe it |
| --- | --- | --- |
| R01 | Run the 30-claim example using original mock data | Batch count and case list |
| R02 | Use multiple steps and at least two sources or tools | Claim, merchant ledger and policy lookups in an activity timeline |
| R03 | Check each claim for conflicts and missing information | Matched, missing and conflicting fields with record references |
| R04 | Recommend a result with precise evidence | Click a cited transaction, receipt or exact offer clause |
| R05 | Display confidence and route uncertain or high-value cases to a person | Confidence label, reason and review queue |
| R06 | Reassess after new evidence | Before and after with the change explained |
| R07 | Detect the reuse group and clear the honest family | Linked accounts and distinct family purchases |
| R08 | Ask a human before consequential action | Explicit review and confirmation with a recorded decision |
| R09 | Build in Antigravity, use provided credits and deploy to Google Cloud | Live URL, Cloud Run and Agent Platform evidence |
| R10 | Demonstrate, document and submit | README with actual test results and failures, video, screenshots, public repo and form |

Source map for the organizer rules is Challenge Categories pages 4 and 6, Participant Guide pages 1–6 and Online Orientation slides 7, 10 and 21–23. The following fixture design and thresholds are project choices. They are not sponsor policies.

## Mock dataset contract

Create a deterministic generator and a versioned seed. Use obviously synthetic identifiers for people, shared phone tokens, addresses, merchants and branches. Use integer PKR amounts, explicit time zones and fixed dates falling within the demo policies. Keep one row per claim, one canonical record per purchase and a separate, initially unavailable evidence update. No PII.

| Seed claims | Count | Fixture design | Expected result for tests only |
| --- | ---: | --- | --- |
| C001–C006 | 6 | Three accounts A, B, C. A and B use purchase T1, B and C use T2, C and A use T3. Change the receipt formatting on two copies. | Identify the three-account component and three reused transactions. Flag all six for human review without accusing any account of proven fraud. |
| C007–C010 | 4 | Four family accounts share a phone token and address. Each has a different verified transaction and eligible receipt. | All four recommended clear. Zero reuse flags. |
| C011–C012 | 2 | Two purchases share an invoice number at one merchant. The second branch and its ledger confirmation are initially missing. | Review the ambiguous match. Later reveal a second branch and a distinct valid transaction. Recheck both, clear the collision and retain the original assessment. |
| C013 | 1 | Unreadable reference with no reliable lookup | Request evidence and send to review. No invented reference. |
| C014 | 1 | Valid purchase, requested reward exactly PKR 5,000 | Human review because of the inclusive high-value threshold. |
| C015 | 1 | Purchase outside an offer's validity | Recommend ineligible, cite the exact date and clause. Any final action needs approval. |
| C016–C030 | 15 | Eligible independent purchases below the threshold | Recommend clear with verifiable records. |

For the first run, reserve the new C012 record outside the agent's accessible dataset. Releasing it should change evidence, never the expected labels. Test a second seed with shuffled claim order and renamed IDs. Avoid embedding answer flags, scenario labels, expected counts or special-case ID branches in the app, model prompt or tool output. Test-only expected values stay outside the deployed image.

## Decision model

Keep three fields separate. A recommendation is CLEAR, REVIEW, NEEDS_EVIDENCE or INELIGIBLE. A confidence label is HIGH, MEDIUM or LOW, with a reason based on evidence completeness. The lifecycle is OPEN, AWAITING_REVIEW, APPROVED or OVERRIDDEN. A suggestion alone never closes a case. A strong duplicate signal can have high confidence and still require human review.

- Use merchant, branch and transaction identity where available. An invoice number by itself is insufficient. A common phone, address, similar image or matching total alone cannot establish duplicate use.
- Quote the linked record and field for every decisive claim. Keep evidence for and against the recommendation visible. If sources conflict, route to a reviewer. Never show invented probabilities.
- High value means a requested reward of at least PKR 5,000 for this demo. Enforce the gate server-side even if the model proposes clearance. Reopen a reviewed case when new relevant evidence arrives. Reject approval of stale revisions.
- Prefer deterministic verification for amounts, dates, identity and repeat-use edges. Let Gemini choose appropriate evidence tools and follow-up checks, then explain the grounded result. The server validates all references and enforces policy.

## UI and scope

Design a restrained, responsive investigation desk. Use a warm neutral canvas, dark ink text, teal for verified evidence and amber for review. Add text labels and icons so color is never the only cue. Prioritize legible numbers, keyboard navigation, loading and recovery states. Default to an operational queue, not a marketing homepage. Put the evidence next to the decision. On small screens use a stacked detail view and an accessible edge list.

Core screens are a queue, case detail with evidence history, a linked-account view and a review queue. Stretch work, in order, is a small interactive graph, Urdu and Pashto with RTL support, then synthetic receipt image extraction and similarity tests. Omit unfinished controls. No unrelated chatbot, user registration, payments, scraping or live customer integrations.

## Decision log

| Date | Decision | Reason |
| --- | --- | --- |
| 2026-12-27 | Category 3 and AITBAAR AI selected by Aman | Focus on fair claim investigation |
| 2026-12-27 | Proposed Example B plus a branch-collision retest | Show official scenario and visible adaptation in one short demo |
| 2026-12-27 | Proposed single Cloud Run service | Reduce deployment overhead and keep Gemini credentials server-side |
