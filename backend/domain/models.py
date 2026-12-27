"""Typed Pydantic domain schemas for AITBAAR AI."""

from __future__ import annotations

from enum import Enum
from typing import Any, Literal

from pydantic import BaseModel, Field


class Recommendation(str, Enum):
    CLEAR = "CLEAR"
    REVIEW = "REVIEW"
    NEEDS_EVIDENCE = "NEEDS_EVIDENCE"
    INELIGIBLE = "INELIGIBLE"


class ConfidenceLabel(str, Enum):
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"
    LOW = "LOW"


class LifecycleStatus(str, Enum):
    OPEN = "OPEN"
    AWAITING_REVIEW = "AWAITING_REVIEW"
    APPROVED = "APPROVED"
    OVERRIDDEN = "OVERRIDDEN"


class EdgeType(str, Enum):
    REUSED_PURCHASE = "REUSED_PURCHASE"
    SHARED_INVOICE_AMBIGUOUS = "SHARED_INVOICE_AMBIGUOUS"
    SHARED_CONTACT = "SHARED_CONTACT"


class EvidenceStrength(str, Enum):
    STRONG = "STRONG"
    AMBIGUOUS = "AMBIGUOUS"
    WEAK_INFORMATIONAL = "WEAK_INFORMATIONAL"


class AgentModeLabel(str, Enum):
    GEMINI_LIVE = "Vertex AI Gemini · Live tool calling"
    LOCAL_DETERMINISTIC = "Local verification · Gemini not connected"


class Account(BaseModel):
    account_id: str
    display_label: str
    phone_token: str
    address_token: str
    registered_at: str


class MerchantTransaction(BaseModel):
    transaction_id: str
    merchant_id: str
    merchant_name: str
    branch_id: str
    branch_name: str
    invoice_ref: str
    amount_pkr: int = Field(gt=0)
    purchase_date: str  # ISO 8601 date YYYY-MM-DD
    purchase_timestamp: str  # Explicit timezone e.g. +05:00
    status: Literal["SETTLED", "PENDING", "VOIDED"] = "SETTLED"
    source: str = "merchant_ledger"


class ReceiptSubmission(BaseModel):
    receipt_id: str
    raw_invoice_text: str
    raw_amount_text: str
    raw_merchant_name: str
    merchant_id: str
    branch_id: str | None = None
    claimed_transaction_id: str | None = None
    declared_amount_pkr: int = Field(gt=0)
    declared_purchase_date: str  # YYYY-MM-DD
    format_variant: str = "standard"


class OfferClause(BaseModel):
    clause_id: str
    title: str
    text: str


class OfferTerm(BaseModel):
    offer_id: str
    version: str
    title: str
    valid_from: str  # YYYY-MM-DD
    valid_to: str  # YYYY-MM-DD
    min_spend_pkr: int = Field(ge=0)
    max_reward_pkr: int = Field(gt=0)
    eligible_merchants: list[str]
    clauses: list[OfferClause]


class ClaimRecord(BaseModel):
    claim_id: str
    submitted_at: str  # ISO timestamp with +05:00
    account_id: str
    offer_id: str
    requested_reward_pkr: int = Field(gt=0)
    receipt: ReceiptSubmission
    note: str = ""


class Citation(BaseModel):
    source_type: Literal["claim", "receipt", "transaction", "offer_clause", "edge"]
    record_id: str
    field: str
    quoted_value: str
    supports: Literal["FOR", "AGAINST", "CONTEXT"] = "FOR"


class FieldCheck(BaseModel):
    field_name: str
    status: Literal["MATCHED", "MISSING", "CONFLICTING", "INFO"]
    claim_value: str | None = None
    ledger_value: str | None = None
    record_ref: str | None = None
    note: str


class RelationshipEdge(BaseModel):
    edge_id: str
    edge_type: EdgeType
    strength: EvidenceStrength
    claim_a: str
    claim_b: str
    account_a: str
    account_b: str
    shared_record_id: str
    shared_detail: str
    adverse_weight: bool
    explanation: str


class AuditEvent(BaseModel):
    event_id: str
    timestamp: str
    tool_name: str
    input_summary: str
    returned_record_ids: list[str]
    matching_facts: list[str] = Field(default_factory=list)
    policy_applied: str | None = None
    outcome: str
    origin: Literal[
        "model_tool_call",
        "deterministic_check",
        "human_action",
        "evidence_update",
    ] = "deterministic_check"
    run_id: str | None = None
    revision: int | None = None


class CaseAssessment(BaseModel):
    claim_id: str
    revision: int = 1
    decision_version: int = 1
    recommendation: Recommendation
    confidence: ConfidenceLabel
    confidence_reason: str
    lifecycle: LifecycleStatus
    requires_human_review: bool
    review_reason: str | None = None
    summary: str
    agent_explanation: str | None = None
    rejected_notes: list[str] = Field(default_factory=list)
    next_step: str
    matched_transaction_id: str | None = None
    field_checks: list[FieldCheck] = Field(default_factory=list)
    citations: list[Citation] = Field(default_factory=list)
    missing_fields: list[str] = Field(default_factory=list)
    conflicting_fields: list[str] = Field(default_factory=list)
    related_claim_ids: list[str] = Field(default_factory=list)
    related_edge_ids: list[str] = Field(default_factory=list)
    tool_sources_used: list[str] = Field(default_factory=list)
    execution_origin: Literal["live_tools", "live_no_tools", "local_only", "degraded"] = "local_only"
    assessed_at: str
    mode_label: str


class ReviewActionRecord(BaseModel):
    action_id: str
    claim_id: str
    revision_reviewed: int
    action: Literal["APPROVE", "OVERRIDE", "REQUEST_EVIDENCE"]
    actor: str
    reason: str
    new_lifecycle: LifecycleStatus
    timestamp: str


class EvidenceUpdateRecord(BaseModel):
    update_id: str
    claim_id: str
    source: str
    added_at: str
    description: str
    payload: dict[str, Any]


class ReuseComponent(BaseModel):
    component_id: str
    account_ids: list[str]
    claim_ids: list[str]
    reused_transaction_ids: list[str]
    edge_ids: list[str]
    summary: str


class CaseDetailResponse(BaseModel):
    session_id: str
    claim: ClaimRecord
    account: Account
    offer: OfferTerm
    matched_transaction: MerchantTransaction | None = None
    current_assessment: CaseAssessment | None = None
    assessment_history: list[CaseAssessment] = Field(default_factory=list)
    related_edges: list[RelationshipEdge] = Field(default_factory=list)
    evidence_updates: list[EvidenceUpdateRecord] = Field(default_factory=list)
    review_history: list[ReviewActionRecord] = Field(default_factory=list)
    audit_events: list[AuditEvent] = Field(default_factory=list)
    available_deferred_evidence: bool = False


class CaseSummaryItem(BaseModel):
    claim_id: str
    account_id: str
    account_label: str
    merchant_name: str
    offer_id: str
    requested_reward_pkr: int
    declared_amount_pkr: int
    declared_purchase_date: str
    submitted_at: str
    recommendation: Recommendation | None = None
    confidence: ConfidenceLabel | None = None
    lifecycle: LifecycleStatus = LifecycleStatus.OPEN
    requires_human_review: bool = False
    revision: int = 0
    matched_transaction_id: str | None = None
    edge_count: int = 0
    strong_edge_count: int = 0
    ambiguous_edge_count: int = 0
    weak_edge_count: int = 0
    has_deferred_evidence: bool = False
    summary: str = "Not yet investigated"


class QueueSummaryStats(BaseModel):
    total_claims: int
    investigated_count: int
    clear_count: int
    review_count: int
    needs_evidence_count: int
    ineligible_count: int
    awaiting_human_review_count: int
    approved_count: int
    overridden_count: int
    reuse_component_count: int
    strong_edge_count: int
    ambiguous_edge_count: int
    weak_contact_edge_count: int
    total_requested_reward_pkr: int


class QueueResponse(BaseModel):
    session_id: str
    mode: Literal["gemini", "local"]
    mode_label: str
    dataset_seed: str
    last_investigated_at: str | None = None
    stats: QueueSummaryStats
    claims: list[CaseSummaryItem]
    reuse_components: list[ReuseComponent] = Field(default_factory=list)
    edges: list[RelationshipEdge] = Field(default_factory=list)


class BatchInvestigationRequest(BaseModel):
    claim_ids: list[str] | None = Field(default=None, max_length=50)


class BatchInvestigationResponse(BaseModel):
    session_id: str
    request_id: str
    mode: Literal["gemini", "local"]
    mode_label: str
    execution_status: Literal["live_tools", "live_no_tools", "local_only", "degraded"] = "local_only"
    model_used: str | None = None
    model_tool_call_count: int = 0
    deterministic_check_count: int = 0
    investigated_count: int
    error_count: int
    errors: list[str] = Field(default_factory=list)
    rejected_notes: list[str] = Field(default_factory=list)
    tool_events: list[AuditEvent] = Field(default_factory=list)
    stats: QueueSummaryStats
    reuse_components: list[ReuseComponent]
    edges: list[RelationshipEdge]
    assessments: list[CaseAssessment]
    started_at: str
    completed_at: str


class AddEvidenceRequest(BaseModel):
    use_deferred_record: bool = False
    branch_id: str | None = Field(default=None, max_length=64)
    branch_name: str | None = Field(default=None, max_length=120)
    transaction_id: str | None = Field(default=None, max_length=64)
    invoice_ref: str | None = Field(default=None, max_length=64)
    amount_pkr: int | None = Field(default=None, gt=0)
    purchase_date: str | None = Field(default=None, max_length=20)
    note: str = Field(default="Additional merchant ledger confirmation.", max_length=500)


class ReviewActionRequest(BaseModel):
    action: Literal["APPROVE", "OVERRIDE", "REQUEST_EVIDENCE"]
    expected_revision: int = Field(ge=1)
    reason: str = Field(default="", max_length=500)
    actor: str = Field(default="demo-reviewer", max_length=80)
    idempotency_key: str | None = Field(default=None, max_length=120)


class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: str
    version: str
    mode: Literal["gemini", "local"]
    mode_label: str
    gemini_configured: bool
    gemini_model: str | None = None
    high_value_threshold_pkr: int


class EvidenceUpdateResponse(BaseModel):
    session_id: str
    claim_id: str
    evidence_update: EvidenceUpdateRecord
    affected_claim_ids: list[str]
    before_assessments: dict[str, CaseAssessment]
    after_assessments: dict[str, CaseAssessment]
    tool_events: list[AuditEvent]
    stats: QueueSummaryStats
    edges: list[RelationshipEdge]
    reuse_components: list[ReuseComponent]
    change_summary: str


class ReviewActionResponse(BaseModel):
    session_id: str
    claim_id: str
    duplicate_ignored: bool = False
    review_action: ReviewActionRecord | None = None
    current_assessment: CaseAssessment
    stats: QueueSummaryStats


class ReceiptCompareRequest(BaseModel):
    merchant_name: str | None = Field(default=None, max_length=120)
    branch_id: str | None = Field(default=None, max_length=64)
    invoice_ref: str | None = Field(default=None, max_length=64)
    amount_pkr: int | None = Field(default=None, gt=0)
    purchase_date: str | None = Field(default=None, max_length=20)


class ReceiptCompareCandidate(BaseModel):
    claim_id: str
    account_id: str
    transaction_id: str | None = None
    merchant_name: str
    branch_id: str | None = None
    invoice_ref: str
    amount_pkr: int
    purchase_date: str
    recommendation: Recommendation | None = None
    match_reasons: list[str]
    differences: list[str]
    severity: Literal["EXACT_MATCH", "PARTIAL_MATCH", "AMOUNT_ONLY"]


class ReceiptCompareResponse(BaseModel):
    session_id: str
    candidate_count: int
    candidates: list[ReceiptCompareCandidate]
    matched_ledger_transaction_ids: list[str]
    summary: str
    disclaimer: str = "Comparison is read-only. No claim was modified, linked, or approved."
