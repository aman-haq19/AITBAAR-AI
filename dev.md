# AITBAAR AI | Phased development plan

Use the audit IDs as acceptance criteria. Update this table only after inspecting the implementation and running checks. This is a planning kit. At handoff there is no application, deployment or test result yet.

| Phase | Outcome | Current status | Checks |
| --- | --- | --- | --- |
| 0 | Workspace, plan and capture checklist | DONE | P00 (PASS) |
| 1 | Working data and verification engine | DONE | D01–D05 (PASS) |
| 2 | First usable local investigation and Gemini integration | DONE | A01–A04 (PASS), U01 (PASS) |
| 3 | Human review, changing evidence and group view | DONE | H01–H04 (PASS), U02 (PASS), X01 (PASS) |
| 4 | Cloud Run deployment and verification | DONE | C01–C03 (PASS — live `https://aitbaar-ai-595444179990.asia-south1.run.app`), C04 (TODO — final credit switch before deadline) |
| 5 | Rehearsal, resilience and optional polish | DONE | Q01–Q03 (PASS), X01–X02 (PASS), X03 (PARTIAL — scanner + compare live, magic-bytes checked, test doubles) |
| 5.5 | Independent audit fixes | DONE | 28/28 pytest PASS, frontend build PASS, cross-case modal & mobile nav fixed, CI workflow added |
| 5.6 | UI polish, loader, concurrency & localization | DONE | 35/35 pytest PASS, `phase56.patch` integrated, `Progress.tsx` + `mutation_lock` + RTL bidi + Cloud Run release |
| 5.7 | Premium visual identity, dark mode, analytics & final polish | DONE | Custom SVG logo/favicon, CSS-variable dark mode, `AnalyticsPanel`, clickable metrics, graph zoom/reset, timeline filters |
| 6 | Evidence pack and submission | TODO | S01–S04 |

**Schedule in PKT** Aim for phases 0–2 on 27 December, phases 3–4 on 28 December, then phases 5–6 on 29 December. Deploy a small working version early if authorized. If time runs short, cut stretch work first. Protect the live test, README and recording time.

## Phase 0 | First 15 minutes

- Remind Aman to capture the first Antigravity prompt or plan now, full screen with date and time visible. Keep screenshots outside the public repo. Screen captures belong to Aman. Do not fabricate them.
- Inspect the existing folder, Git, installed tools and available ports. Read the five project references. Choose the smallest compatible setup. Do not reset an existing project. Print a short plan, then proceed.
- Create a concise README, .gitignore, .dockerignore, safe .env.example with placeholders, and a local run/test guide. Record exact commands for the owner's actual shell. Prefer scripts that work on Windows and Linux. No account changes.
- Prepare a private four-folder screenshot checklist outside the public build context or in an ignored local directory. Do not commit evidence images.

## Phase 1 | Prove the investigation works on fixtures

- Implement the data generator and schemas in bran.md, input validation and separate test expectations. Seed an isolated session. Build read-only tools to fetch claims, search the merchant ledger, find related purchases and read versioned terms.
- Add a deterministic evidence engine. Join records, compute precise matching edges, check dates and amounts, detect missing/conflicting fields and generate typed recommendations with citations. Write tests as each behavior is added.
- Expose a health endpoint, a queue and case details with evidence. Document example calls. Ensure the first run cannot see the later evidence.
- Run D01–D05 with a second seed and renamed IDs. Capture progress stage one. Do not wait for cloud access to test the engine.

## Phase 2 | Deliver an end-to-end local build

- Implement the live agent path in dev_rules.md. Give Gemini constrained read-only tools. Record the public tool activity, evidence IDs and outcomes. Use batched tools for the 30 claims. Request a follow-up lookup only where useful. Validate citations server-side.
- Implement a clearly labelled local rules-only mode if credentials are absent. Exercise the real SDK adapter with a test double in automated tests. A simulated model response is valid only inside tests. A live model check remains unverified until a real request succeeds.
- Build the React queue with a 30-claim investigation button, progress, totals computed from responses, filterable cases, evidence detail, review status, confidence reason and source drawer. A reviewer should be able to open a flagged pair and a cleared family member. Keep state changes isolated by demo session.
- Run backend tests, frontend typecheck and production build. Start the local app, inspect it in a browser where available, test a full batch and open two contrasting cases. Record results and capture progress stage two. When a genuine issue arises, document the failure and fix for the required build screenshot.
- First session ends here unless Aman requests more. Leave a working app running when possible and provide the actual local URL. Call out any missing real Gemini check.

## Phase 3 | Make the decision change visible

- Add the case-specific evidence update in bran.md through a generic validated evidence endpoint. Store revision, evidence delta, timestamp, old and new results, citations and reviewer actions. Invalidate prior approval on reviewable changes.
- Build a confirmation step for simulated approve, override with reason and request-evidence actions. Protect on the server. Show high-value and uncertain cases in the review queue. Require the latest revision. Test duplicate clicks.
- Add linked-account view with labelled edges and an accessible list. Explain why the shared family contact is weak evidence and repeated verified purchases are strong evidence. A simple list is sufficient before a graph.
- Run H01–H04 and U02. Reset and repeat the official test plus the new evidence test. Save actual findings including failures in README.

## Phase 4 | Deploy with event credits

- Use the participant guide's Antigravity route. Owner uses a personal Gmail account, claims the support-group link in Incognito, selects the active event billing account and enters the credited Project ID in Antigravity's Google Cloud project setup. The guide describes the Pay As You Go option. Never enter a bank card or prepay. If asked, stop that step and contact event support.
- Each link gives $5. It expires 12 hours after sharing. A claimed credit may expire early after one hour of inactivity and is removed 12 hours after claiming. Prepare first, then claim. Links are tentatively shared at midnight and noon PKT through 29 December, with a final 10 PM link on 29 December. Capture each Active account and its project link. Switch billing for the same project before expiry.
- Prepare one production image with a built frontend served by FastAPI and a server listening on 0.0.0.0 and PORT. Exclude local secrets, private screenshots, tests and expected outcomes. Verify production build, health, SPA paths and API behavior locally.
- The commands below follow Participant Guide p. 4 and use a proposed service name. They are for an explicitly authorized deployment only. Substitute the verified event project in both places. Verify the billing account, runtime identity, permitted model and API access first. Use least privilege. Do not grant broad roles or change billing.

```sh
gcloud config set project YOUR_PROJECT_ID
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com aiplatform.googleapis.com
gcloud run deploy aitbaar-ai --source . --region asia-south1 --allow-unauthenticated --set-env-vars GOOGLE_GENAI_USE_ENTERPRISE=1,GOOGLE_CLOUD_PROJECT=YOUR_PROJECT_ID,GOOGLE_CLOUD_LOCATION=global
```

- If the app requires a model setting, include its verified value in the deployment configuration. Check the actual adapter uses Vertex AI and ADC. Do not assume an environment variable alone proves live model use.
- From Incognito test the public URL, run all 30, inspect citations, add evidence, confirm review and reset. Confirm real Agent Platform requests in the console. Capture the Cloud Run service with ID and URL, the request metrics, live app and scenario result. A $5 balance may take time to update.
- For the final 29 December 10 PM PKT link, switch the same project's billing and retest its URL. Record the demo while live. The guide says the video and screenshots can be used without losing marks if credits later expire.

## Phase 5 | Test, polish and rehearse

- Rerun the full audit on the release candidate. Check API timeouts, model failure, repeated clicks, evidence injection as inert text, stale reviews, two independent users, keyboard access, mobile layout and demo reset. Verify the README matches actual behavior.
- Add stretch items only if core checks pass. Test each language separately, including RTL layout. For optional receipt images use original synthetic images, variants and negative controls. Do not claim accuracy from untested examples.
- In the video use the deployed URL throughout. Suggested 2 minute 35 second rehearsal follows.

| Time | Show |
| --- | --- |
| 0:00–0:15 | State the risk of blocking a family for sharing a phone. Show the public URL. |
| 0:15–0:45 | Run 30 claims and open the tool activity and exact records. |
| 0:45–1:15 | Contrast the three-account reuse group with the cleared family. |
| 1:15–1:50 | Add merchant evidence. Compare the first and revised decisions. |
| 1:50–2:15 | Show the high-value approval gate and history. |
| 2:15–2:35 | Show actual test outcomes, limitations and the benefit to a reviewer. |

## Phase 6 | Submission checklist

**Deadline Tuesday 29 December 2026, 11:59 PM Pakistan time.** Aim to submit by 11 PM. Late entries are not judged. Form from Participant Guide p. 5 is https://forms.gle/EBEnu8HrQ31TpGiS9

1. README covers category and purpose, setup, environment variables without secrets, architecture and tools, synthetic data, official scenario, expected versus actual results, failures, limitations, reproducible commands and credits for libraries/templates. Never claim all tests passed if some were skipped.
2. Prepare at least eight numbered full-screen screenshots with date and time visible, keys hidden. Capture all required views even when that needs more than eight. Use BuildSprint_AmanUlHaq_Category3 as the main folder.
   - 1-credits contains every active credit account and its project linkage.
   - 2-build contains the first prompt or plan, two or more progress stages and a genuine problem fixed in Antigravity.
   - 3-deploy contains Cloud Run with Project ID and URL plus Agent Platform API requests.
   - 4-app contains the deployed app at its public URL and scenario results.
3. Compress the main folder as BuildSprint_AmanUlHaq_Category3.zip under 50 MB. Open the archive and check it. Keep this separate from the starter kit. Do not include credentials or real customer records.
4. Check the public GitHub repository and 2–3 minute live demo link in Incognito. Prepare registered name and email, category, title, two sentences, Antigravity, Cloud Project ID, public app URL, repository, video and the screenshot ZIP. Google sign-in is needed for upload. Aman controls publishing and submission. Record confirmation only after it exists.
