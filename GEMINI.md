# AITBAAR AI | Workspace instructions

The current folder is the project root. Never scaffold a second aitbaar_ai directory inside it. The owner is Aman Ul Haq, an individual BuildSprint 2026 participant. Build this project in Antigravity. Keep the work original and local to this workspace.

## Start or resume

1. Read this file, bran.md (product decisions), dev.md (delivery phases), dev_rules.md (engineering boundaries) and implementation_audit.md (requirements and evidence). Use FIRST_PROMPT.md for the first session only. On subsequent sessions, resume from the audit checkpoint.
2. Inspect the actual tree, Git status, manifests, configuration, application routes and tests. Preserve existing work. Report conflicts between documentation and observed behavior. Never assume a checked box is correct.
3. Use explicit owner instructions and the event rules first. Distinguish an organizer requirement from a design choice. Keep the official task fixed at Category 3, Example B. Update the decision log if changing a design choice.
4. Plan the next small, testable increment, then implement it. Work through all phases requested in the current message. Keep unrelated changes out. When credentials are missing, work on independent local tasks and record what still needs a live check.
5. At every phase boundary run the relevant tests, inspect the resulting behavior, reconcile implementation_audit.md against code and evidence, then update dev.md. A phase can be partial. Never turn a blocked check green.
6. End a session with the working directory, changes, startup command, exact tests and outcomes, demo steps, screenshots to capture now, blockers and next action. Communicate with Aman in concise Roman Urdu. Use English for code, documentation, UI defaults and the public README.

## Standing guardrails

- Use only invented data. Keep test expectations separate from runtime data. Never expose credentials or ask for secrets in chat.
- Reviews are simulated. No real payouts, messages, sanctions or external account changes. Never submit, publish, spend money or change cloud billing without the owner's explicit authorization.
- **Authorized GitHub Workflow (owner-approved):** Push verified milestones to the public repository `https://github.com/aman-haq19/AITBAAR-AI` (`origin`, branch `main`) using Conventional Commits after running tests, updating `implementation_audit.md`, and verifying no secrets/private files/billing identifiers are staged. Never force push or fabricate commit history.
- **Windows Toolchain Notes:** Use `npm.cmd` (PowerShell blocks `npm.ps1`) and `gcloud.cmd`. Active GCP project for competition credits is `gdp-event-ofxuwf` (`location=global`, ADC configured, model `gemini-3.5-flash-lite`). Do not deploy publicly to Cloud Run until explicitly authorized after Phase 3 verification.
- Do not wait for routine design choices. Do request a decision for destructive changes, unclear ownership or an external action that lacks authorization.
- Preserve an honest audit trail. Show tool names, cited facts and concise reasons to users. Keep model-internal reasoning private.
- If the workspace lacks a referenced file, report it and recover from the other documents where unambiguous. Do not wipe an existing app to make it match the plan.
