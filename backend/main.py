"""FastAPI application for AITBAAR AI."""

from __future__ import annotations

import base64
import uuid
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from backend.agent.gemini_adapter import GeminiUnavailableError, run_investigation
from backend.agent.receipt_scanner import ReceiptScanError, scan_receipt_bytes
from backend.config import get_settings
from backend.domain.models import (
    AddEvidenceRequest,
    AgentModeLabel,
    AuditEvent,
    BatchInvestigationRequest,
    BatchInvestigationResponse,
    CaseAssessment,
    CaseDetailResponse,
    CaseSummaryItem,
    EdgeType,
    EvidenceUpdateRecord,
    EvidenceUpdateResponse,
    HealthResponse,
    LifecycleStatus,
    MerchantTransaction,
    QueueResponse,
    QueueSummaryStats,
    Recommendation,
    ReviewActionRecord,
    ReviewActionRequest,
    ReviewActionResponse,
)
from backend.domain.verifier import run_deterministic_verification
from backend.storage import SessionState, SessionStore, now_pkt_iso

load_dotenv()

settings = get_settings()
store = SessionStore()

app = FastAPI(
    title="AITBAAR AI",
    description="Reward Claim Fraud Investigation Agent (GDG Peshawar BuildSprint 2026 · Category 3, Example B)",
    version="0.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _compute_stats(session: SessionState) -> QueueSummaryStats:
    claims = session.bundle.claims
    assessments = session.assessments
    edges = session.edges

    clear_count = sum(1 for a in assessments.values() if a.recommendation == Recommendation.CLEAR)
    review_count = sum(1 for a in assessments.values() if a.recommendation == Recommendation.REVIEW)
    needs_ev_count = sum(1 for a in assessments.values() if a.recommendation == Recommendation.NEEDS_EVIDENCE)
    ineligible_count = sum(1 for a in assessments.values() if a.recommendation == Recommendation.INELIGIBLE)
    awaiting_count = sum(1 for a in assessments.values() if a.lifecycle == LifecycleStatus.AWAITING_REVIEW)
    approved_count = sum(1 for a in assessments.values() if a.lifecycle == LifecycleStatus.APPROVED)
    overridden_count = sum(1 for a in assessments.values() if a.lifecycle == LifecycleStatus.OVERRIDDEN)

    strong_edges = sum(1 for e in edges if e.edge_type == EdgeType.REUSED_PURCHASE)
    ambig_edges = sum(1 for e in edges if e.edge_type == EdgeType.SHARED_INVOICE_AMBIGUOUS)
    weak_edges = sum(1 for e in edges if e.edge_type == EdgeType.SHARED_CONTACT)

    return QueueSummaryStats(
        total_claims=len(claims),
        investigated_count=len(assessments),
        clear_count=clear_count,
        review_count=review_count,
        needs_evidence_count=needs_ev_count,
        ineligible_count=ineligible_count,
        awaiting_human_review_count=awaiting_count,
        approved_count=approved_count,
        overridden_count=overridden_count,
        reuse_component_count=len(session.reuse_components),
        strong_edge_count=strong_edges,
        ambiguous_edge_count=ambig_edges,
        weak_contact_edge_count=weak_edges,
        total_requested_reward_pkr=sum(c.requested_reward_pkr for c in claims.values()),
    )


def _build_queue_response(session: SessionState) -> QueueResponse:
    items: list[CaseSummaryItem] = []
    for cid in session.bundle.claim_order:
        claim = session.bundle.claims[cid]
        account = session.bundle.accounts[claim.account_id]
        a = session.assessments.get(cid)
        claim_edges = [e for e in session.edges if e.claim_a == cid or e.claim_b == cid]
        items.append(
            CaseSummaryItem(
                claim_id=cid,
                account_id=account.account_id,
                account_label=account.display_label,
                merchant_name=claim.receipt.raw_merchant_name,
                offer_id=claim.offer_id,
                requested_reward_pkr=claim.requested_reward_pkr,
                declared_amount_pkr=claim.receipt.declared_amount_pkr,
                declared_purchase_date=claim.receipt.declared_purchase_date,
                submitted_at=claim.submitted_at,
                recommendation=a.recommendation if a else None,
                confidence=a.confidence if a else None,
                lifecycle=a.lifecycle if a else LifecycleStatus.OPEN,
                requires_human_review=a.requires_human_review if a else False,
                revision=a.revision if a else 0,
                matched_transaction_id=a.matched_transaction_id if a else None,
                edge_count=len(claim_edges),
                strong_edge_count=sum(1 for e in claim_edges if e.edge_type == EdgeType.REUSED_PURCHASE),
                ambiguous_edge_count=sum(1 for e in claim_edges if e.edge_type == EdgeType.SHARED_INVOICE_AMBIGUOUS),
                weak_edge_count=sum(1 for e in claim_edges if e.edge_type == EdgeType.SHARED_CONTACT),
                has_deferred_evidence=cid in session.bundle.deferred_evidence,
                summary=a.summary if a else "Not yet investigated",
            )
        )

    mode = "gemini" if settings.resolved_agent_mode == "gemini" else "local"
    mode_label = (
        AgentModeLabel.GEMINI_LIVE.value
        if mode == "gemini"
        else AgentModeLabel.LOCAL_DETERMINISTIC.value
    )
    return QueueResponse(
        session_id=session.session_id,
        mode=mode,  # type: ignore[arg-type]
        mode_label=mode_label,
        dataset_seed=session.bundle.seed,
        last_investigated_at=session.last_investigated_at,
        stats=_compute_stats(session),
        claims=items,
        reuse_components=session.reuse_components,
        edges=session.edges,
    )


def _resolve_session(x_session_id: str | None, query_session_id: str | None = None) -> SessionState:
    return store.get_or_create(x_session_id or query_session_id)


@app.get("/api/health", response_model=HealthResponse)
def health() -> HealthResponse:
    mode = "gemini" if settings.resolved_agent_mode == "gemini" else "local"
    mode_label = (
        AgentModeLabel.GEMINI_LIVE.value
        if mode == "gemini"
        else AgentModeLabel.LOCAL_DETERMINISTIC.value
    )
    return HealthResponse(
        status="ok",
        service="aitbaar-ai",
        version="0.2.0",
        mode=mode,  # type: ignore[arg-type]
        mode_label=mode_label,
        gemini_configured=settings.has_vertex_config,
        gemini_model=settings.gemini_model if settings.has_vertex_config else None,
        high_value_threshold_pkr=settings.high_value_threshold_pkr,
    )


@app.get("/api/session")
def get_session(
    x_session_id: str | None = Header(default=None, alias="X-Session-Id"),
) -> dict[str, Any]:
    session = _resolve_session(x_session_id)
    return {
        "session_id": session.session_id,
        "claim_count": len(session.bundle.claims),
        "investigated_count": len(session.assessments),
        "mode_label": session.last_mode_label,
    }


@app.post("/api/session/reset", response_model=QueueResponse)
def reset_session(
    x_session_id: str | None = Header(default=None, alias="X-Session-Id"),
) -> QueueResponse:
    session = _resolve_session(x_session_id)
    reset_state = store.reset(session.session_id)
    return _build_queue_response(reset_state)


@app.get("/api/queue", response_model=QueueResponse)
def get_queue(
    x_session_id: str | None = Header(default=None, alias="X-Session-Id"),
    session_id: str | None = Query(default=None),
) -> QueueResponse:
    session = _resolve_session(x_session_id, session_id)
    return _build_queue_response(session)


@app.post("/api/investigate", response_model=BatchInvestigationResponse)
def investigate_batch(
    payload: BatchInvestigationRequest | None = None,
    x_session_id: str | None = Header(default=None, alias="X-Session-Id"),
) -> BatchInvestigationResponse:
    session = _resolve_session(x_session_id)
    req_claim_ids = payload.claim_ids if payload else None
    if req_claim_ids is not None:
        if len(req_claim_ids) > settings.max_batch_size:
            raise HTTPException(
                status_code=400,
                detail=f"Batch size exceeds limit of {settings.max_batch_size}.",
            )
        unknown = [cid for cid in req_claim_ids if cid not in session.bundle.claims]
        if unknown:
            raise HTTPException(
                status_code=404,
                detail=f"Unknown claim ID(s): {', '.join(unknown)}",
            )

    started_at = now_pkt_iso()
    try:
        result = run_investigation(session, settings, claim_ids=req_claim_ids)
    except GeminiUnavailableError as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Live Vertex AI Gemini unavailable: {exc}",
        ) from exc

    completed_at = now_pkt_iso()

    # Commit assessments and audit events to this isolated session only
    for cid, assessment in result.verification.assessments.items():
        session.assessments[cid] = assessment
        session.assessment_history.setdefault(cid, []).append(assessment.model_copy(deep=True))

    session.edges = result.verification.edges
    session.reuse_components = result.verification.reuse_components
    session.audit_events.extend(result.toolbox.events)
    session.last_investigated_at = completed_at
    session.last_mode = result.mode
    session.last_mode_label = result.mode_label

    return BatchInvestigationResponse(
        session_id=session.session_id,
        request_id=result.request_id,
        mode=result.mode,  # type: ignore[arg-type]
        mode_label=result.mode_label,
        model_used=result.model_used,
        investigated_count=len(result.verification.assessments),
        error_count=len(result.errors),
        errors=result.errors,
        tool_events=result.toolbox.events,
        stats=_compute_stats(session),
        reuse_components=session.reuse_components,
        edges=session.edges,
        assessments=list(result.verification.assessments.values()),
        started_at=started_at,
        completed_at=completed_at,
    )


@app.get("/api/cases/{claim_id}", response_model=CaseDetailResponse)
def get_case_detail(
    claim_id: str,
    x_session_id: str | None = Header(default=None, alias="X-Session-Id"),
) -> CaseDetailResponse:
    session = _resolve_session(x_session_id)
    claim = session.bundle.claims.get(claim_id)
    if claim is None:
        raise HTTPException(status_code=404, detail=f"Claim '{claim_id}' not found.")

    account = session.bundle.accounts[claim.account_id]
    offer = session.bundle.offers[claim.offer_id]
    assessment = session.assessments.get(claim_id)
    matched_tx = (
        session.bundle.transactions.get(assessment.matched_transaction_id)
        if assessment and assessment.matched_transaction_id
        else None
    )
    related_edges = [e for e in session.edges if e.claim_a == claim_id or e.claim_b == claim_id]

    return CaseDetailResponse(
        session_id=session.session_id,
        claim=claim,
        account=account,
        offer=offer,
        matched_transaction=matched_tx,
        current_assessment=assessment,
        assessment_history=session.assessment_history.get(claim_id, []),
        related_edges=related_edges,
        evidence_updates=session.evidence_updates.get(claim_id, []),
        review_history=session.review_history.get(claim_id, []),
        audit_events=[
            ev
            for ev in session.audit_events
            if claim_id in ev.returned_record_ids or ev.tool_name in {"get_offer_terms", "lookup_transactions"}
        ][-12:],
        available_deferred_evidence=claim_id in session.bundle.deferred_evidence,
    )


@app.get("/api/audit")
def get_audit_log(
    x_session_id: str | None = Header(default=None, alias="X-Session-Id"),
) -> dict[str, Any]:
    session = _resolve_session(x_session_id)
    return {
        "session_id": session.session_id,
        "event_count": len(session.audit_events),
        "events": [e.model_dump() for e in session.audit_events],
    }


@app.post("/api/cases/{claim_id}/evidence", response_model=EvidenceUpdateResponse)
def add_case_evidence(
    claim_id: str,
    payload: AddEvidenceRequest,
    x_session_id: str | None = Header(default=None, alias="X-Session-Id"),
) -> EvidenceUpdateResponse:
    """Attach new verified merchant evidence and reinvestigate affected claims only.

    - Retains prior revisions in assessment_history for side-by-side comparison.
    - Leaves unrelated claim assessments untouched.
    - Reopens any previously reviewed affected claim to AWAITING_REVIEW.
    """
    session = _resolve_session(x_session_id)
    claim = session.bundle.claims.get(claim_id)
    if claim is None:
        raise HTTPException(status_code=404, detail=f"Claim '{claim_id}' not found.")

    timestamp = now_pkt_iso()
    update_id = f"EVU-{uuid.uuid4().hex[:8].upper()}"
    new_txn: MerchantTransaction | None = None
    description = payload.note.strip() or "Additional merchant ledger confirmation."
    update_source = "manual_evidence_api"

    if payload.use_deferred_record:
        deferred = session.bundle.deferred_evidence.pop(claim_id, None)
        if deferred is None:
            raise HTTPException(
                status_code=409,
                detail=f"No deferred merchant evidence record is available for claim '{claim_id}'.",
            )
        new_txn = deferred.transaction
        claim.receipt.branch_id = deferred.receipt_branch_id
        claim.receipt.claimed_transaction_id = new_txn.transaction_id
        claim.receipt.format_variant = "branch_confirmed_update"
        description = deferred.description
        update_source = new_txn.source
    else:
        if not payload.branch_id or not payload.transaction_id:
            raise HTTPException(
                status_code=400,
                detail="Either use_deferred_record=true or both branch_id and transaction_id are required.",
            )
        inv_ref = (payload.invoice_ref or claim.receipt.raw_invoice_text).strip()
        amount_pkr = payload.amount_pkr or claim.receipt.declared_amount_pkr
        purchase_date = payload.purchase_date or claim.receipt.declared_purchase_date
        new_txn = MerchantTransaction(
            transaction_id=payload.transaction_id.strip(),
            merchant_id=claim.receipt.merchant_id,
            merchant_name=claim.receipt.raw_merchant_name,
            branch_id=payload.branch_id.strip(),
            branch_name=payload.branch_name.strip() if payload.branch_name else payload.branch_id.strip(),
            invoice_ref=inv_ref,
            amount_pkr=amount_pkr,
            purchase_date=purchase_date,
            purchase_timestamp=f"{purchase_date}T15:00:00+05:00",
            source="merchant_ledger_update",
        )
        claim.receipt.branch_id = new_txn.branch_id
        claim.receipt.claimed_transaction_id = new_txn.transaction_id
        update_source = new_txn.source

    # Insert new transaction into active session ledger
    session.bundle.transactions[new_txn.transaction_id] = new_txn

    ev_record = EvidenceUpdateRecord(
        update_id=update_id,
        claim_id=claim_id,
        source=update_source,
        added_at=timestamp,
        description=description,
        payload={
            "transaction_id": new_txn.transaction_id,
            "merchant_id": new_txn.merchant_id,
            "branch_id": new_txn.branch_id,
            "branch_name": new_txn.branch_name,
            "invoice_ref": new_txn.invoice_ref,
            "amount_pkr": new_txn.amount_pkr,
            "purchase_date": new_txn.purchase_date,
        },
    )
    session.evidence_updates.setdefault(claim_id, []).append(ev_record)

    # Identify affected claims: target + any claim currently sharing an invoice/reuse edge with it
    affected_set = {claim_id}
    for edge in session.edges:
        if edge.edge_type in {EdgeType.SHARED_INVOICE_AMBIGUOUS, EdgeType.REUSED_PURCHASE}:
            if edge.claim_a == claim_id:
                affected_set.add(edge.claim_b)
            elif edge.claim_b == claim_id:
                affected_set.add(edge.claim_a)
    affected_ids = sorted(affected_set)

    # Capture BEFORE snapshots (deep copies so history stays immutable)
    before_map: dict[str, CaseAssessment] = {}
    for cid in affected_ids:
        prev = session.assessments.get(cid)
        if prev is not None:
            before_map[cid] = prev.model_copy(deep=True)

    # Re-verify ONLY the affected claims deterministically using the updated ledger
    ver_out, tb = run_deterministic_verification(
        session,
        high_value_threshold_pkr=settings.high_value_threshold_pkr,
        mode_label=session.last_mode_label,
        claim_ids=affected_ids,
    )

    after_map: dict[str, CaseAssessment] = {}
    for cid, new_assessment in ver_out.assessments.items():
        prev = before_map.get(cid)
        # Reopen previously finalized (APPROVED / OVERRIDDEN) cases when new evidence changes them
        if prev is not None and prev.lifecycle in {LifecycleStatus.APPROVED, LifecycleStatus.OVERRIDDEN}:
            new_assessment.lifecycle = LifecycleStatus.AWAITING_REVIEW
            new_assessment.requires_human_review = True
            new_assessment.review_reason = (
                f"Reopened automatically after new evidence {update_id} on {claim_id}."
            )
        session.assessments[cid] = new_assessment
        session.assessment_history.setdefault(cid, []).append(new_assessment.model_copy(deep=True))
        after_map[cid] = new_assessment

    session.edges = ver_out.edges
    session.reuse_components = ver_out.reuse_components

    # Log evidence addition event in public audit timeline
    ev_audit = AuditEvent(
        event_id=f"EVT-{uuid.uuid4().hex[:8].upper()}",
        timestamp=timestamp,
        tool_name="add_merchant_evidence",
        input_summary=f"claim={claim_id}, txn={new_txn.transaction_id}, branch={new_txn.branch_id}",
        returned_record_ids=[new_txn.transaction_id, *affected_ids],
        matching_facts=[f"update_id={update_id}", f"reinvestigated={len(affected_ids)}"],
        policy_applied="OFFER-WINTER-2026#C3",
        outcome=description,
    )
    tool_events = [ev_audit, *tb.events]
    session.audit_events.extend(tool_events)
    session.last_investigated_at = timestamp

    changes = []
    for cid in affected_ids:
        b = before_map.get(cid)
        a = after_map.get(cid)
        if b and a:
            changes.append(f"{cid}: {b.recommendation.value} -> {a.recommendation.value} (Rev {b.revision} -> {a.revision})")
        elif a:
            changes.append(f"{cid}: NONE -> {a.recommendation.value} (Rev {a.revision})")
    change_summary = "; ".join(changes)

    return EvidenceUpdateResponse(
        session_id=session.session_id,
        claim_id=claim_id,
        evidence_update=ev_record,
        affected_claim_ids=affected_ids,
        before_assessments=before_map,
        after_assessments=after_map,
        tool_events=tool_events,
        stats=_compute_stats(session),
        edges=session.edges,
        reuse_components=session.reuse_components,
        change_summary=change_summary,
    )


@app.post("/api/cases/{claim_id}/review", response_model=ReviewActionResponse)
def submit_human_review(
    claim_id: str,
    payload: ReviewActionRequest,
    x_session_id: str | None = Header(default=None, alias="X-Session-Id"),
) -> ReviewActionResponse:
    """Simulated human review action with strict revision, reason, and idempotency checks."""
    session = _resolve_session(x_session_id)
    if claim_id not in session.bundle.claims:
        raise HTTPException(status_code=404, detail=f"Claim '{claim_id}' not found.")

    current = session.assessments.get(claim_id)
    if current is None:
        raise HTTPException(
            status_code=400,
            detail=f"Claim '{claim_id}' has not been investigated yet.",
        )

    # Idempotency check against duplicate button clicks
    idem_key = (payload.idempotency_key or "").strip()
    if idem_key and idem_key in session.used_idempotency_keys:
        return ReviewActionResponse(
            session_id=session.session_id,
            claim_id=claim_id,
            duplicate_ignored=True,
            review_action=None,
            current_assessment=current,
            stats=_compute_stats(session),
        )

    # Stale revision protection
    if payload.expected_revision != current.revision:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Stale revision for {claim_id}: expected Rev {payload.expected_revision}, "
                f"but current revision is Rev {current.revision}. Refresh before reviewing."
            ),
        )

    reason = payload.reason.strip()
    if payload.action == "OVERRIDE" and not reason:
        raise HTTPException(
            status_code=400,
            detail="A written reason is required to override an agent recommendation.",
        )
    if payload.action == "REQUEST_EVIDENCE" and not reason:
        reason = "Reviewer requested additional supporting merchant evidence."
    if payload.action == "APPROVE" and not reason:
        reason = f"Reviewer confirmed simulated recommendation ({current.recommendation.value})."

    new_lifecycle = (
        LifecycleStatus.APPROVED
        if payload.action == "APPROVE"
        else LifecycleStatus.OVERRIDDEN
        if payload.action == "OVERRIDE"
        else LifecycleStatus.AWAITING_REVIEW
    )

    timestamp = now_pkt_iso()
    record = ReviewActionRecord(
        action_id=f"REV-{uuid.uuid4().hex[:8].upper()}",
        claim_id=claim_id,
        revision_reviewed=current.revision,
        action=payload.action,
        actor=payload.actor.strip() or "demo-reviewer",
        reason=reason,
        new_lifecycle=new_lifecycle,
        timestamp=timestamp,
    )
    session.review_history.setdefault(claim_id, []).append(record)
    if idem_key:
        session.used_idempotency_keys.add(idem_key)

    current.lifecycle = new_lifecycle
    if new_lifecycle in {LifecycleStatus.APPROVED, LifecycleStatus.OVERRIDDEN}:
        current.requires_human_review = False
    else:
        current.requires_human_review = True

    session.audit_events.append(
        AuditEvent(
            event_id=f"EVT-{uuid.uuid4().hex[:8].upper()}",
            timestamp=timestamp,
            tool_name="human_review_action",
            input_summary=f"claim={claim_id}, action={payload.action}, rev={current.revision}",
            returned_record_ids=[claim_id, record.action_id],
            matching_facts=[f"actor={record.actor}", f"lifecycle={new_lifecycle.value}"],
            outcome=f"Simulated review recorded: {payload.action} — {reason}",
        )
    )

    return ReviewActionResponse(
        session_id=session.session_id,
        claim_id=claim_id,
        duplicate_ignored=False,
        review_action=record,
        current_assessment=current,
        stats=_compute_stats(session),
    )


class ReceiptScanPayload(BaseModel):
    image_base64: str = Field(min_length=16, max_length=3_000_000)
    mime_type: str = Field(default="image/png", max_length=40)


@app.post("/api/receipts/scan")
def scan_receipt_endpoint(payload: ReceiptScanPayload) -> dict[str, Any]:
    """Extract structured fields from an allowlisted synthetic receipt image in memory."""
    raw_b64 = payload.image_base64.strip()
    if "," in raw_b64 and raw_b64.startswith("data:"):
        raw_b64 = raw_b64.split(",", 1)[1]
    try:
        image_bytes = base64.b64decode(raw_b64, validate=True)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid base64 image payload: {exc}") from exc

    try:
        return scan_receipt_bytes(image_bytes, payload.mime_type.strip().lower(), settings)
    except ReceiptScanError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.get("/api/export/report")
def export_investigation_report(
    x_session_id: str | None = Header(default=None, alias="X-Session-Id"),
) -> dict[str, Any]:
    """Downloadable structured JSON investigation report scoped to this session."""
    session = _resolve_session(x_session_id)
    queue_data = _build_queue_response(session)
    return {
        "report_title": "AITBAAR AI — Investigation Report",
        "generated_at": now_pkt_iso(),
        "disclaimer": (
            "Synthetic demonstration data only. All reviews and decisions are simulated. "
            "No real payouts, messages, or sanctions were executed."
        ),
        "session_id": session.session_id,
        "mode": queue_data.mode,
        "mode_label": queue_data.mode_label,
        "stats": queue_data.stats.model_dump(),
        "reuse_components": [rc.model_dump() for rc in session.reuse_components],
        "assessments": [a.model_dump() for a in session.assessments.values()],
        "evidence_updates": {
            cid: [ev.model_dump() for ev in updates]
            for cid, updates in session.evidence_updates.items()
        },
        "review_history": {
            cid: [r.model_dump() for r in reviews]
            for cid, reviews in session.review_history.items()
        },
        "tool_activity": [ev.model_dump() for ev in session.audit_events],
    }


# Serve built React SPA in production / unified single-service mode
_FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if _FRONTEND_DIST.is_dir():
    assets_dir = _FRONTEND_DIST / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str) -> FileResponse:
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found.")
        candidate = _FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(_FRONTEND_DIST / "index.html"))
