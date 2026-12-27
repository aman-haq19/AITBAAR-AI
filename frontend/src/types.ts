export type Recommendation = 'CLEAR' | 'REVIEW' | 'NEEDS_EVIDENCE' | 'INELIGIBLE';
export type ConfidenceLabel = 'HIGH' | 'MEDIUM' | 'LOW';
export type LifecycleStatus = 'OPEN' | 'AWAITING_REVIEW' | 'APPROVED' | 'OVERRIDDEN';
export type EdgeType = 'REUSED_PURCHASE' | 'SHARED_INVOICE_AMBIGUOUS' | 'SHARED_CONTACT';
export type EvidenceStrength = 'STRONG' | 'AMBIGUOUS' | 'WEAK_INFORMATIONAL';

export interface Account {
  account_id: string;
  display_label: string;
  phone_token: string;
  address_token: string;
  registered_at: string;
}

export interface MerchantTransaction {
  transaction_id: string;
  merchant_id: string;
  merchant_name: string;
  branch_id: string;
  branch_name: string;
  invoice_ref: string;
  amount_pkr: number;
  purchase_date: string;
  purchase_timestamp: string;
  status: 'SETTLED' | 'PENDING' | 'VOIDED';
  source: string;
}

export interface ReceiptSubmission {
  receipt_id: string;
  raw_invoice_text: string;
  raw_amount_text: string;
  raw_merchant_name: string;
  merchant_id: string;
  branch_id: string | null;
  claimed_transaction_id: string | null;
  declared_amount_pkr: number;
  declared_purchase_date: string;
  format_variant: string;
}

export interface OfferClause {
  clause_id: string;
  title: string;
  text: string;
}

export interface OfferTerm {
  offer_id: string;
  version: string;
  title: string;
  valid_from: string;
  valid_to: string;
  min_spend_pkr: number;
  max_reward_pkr: number;
  eligible_merchants: string[];
  clauses: OfferClause[];
}

export interface ClaimRecord {
  claim_id: string;
  submitted_at: string;
  account_id: string;
  offer_id: string;
  requested_reward_pkr: number;
  receipt: ReceiptSubmission;
  note: string;
}

export interface Citation {
  source_type: 'claim' | 'receipt' | 'transaction' | 'offer_clause' | 'edge';
  record_id: string;
  field: string;
  quoted_value: string;
  supports: 'FOR' | 'AGAINST' | 'CONTEXT';
}

export interface FieldCheck {
  field_name: string;
  status: 'MATCHED' | 'MISSING' | 'CONFLICTING' | 'INFO';
  claim_value: string | null;
  ledger_value: string | null;
  record_ref: string | null;
  note: string;
}

export interface RelationshipEdge {
  edge_id: string;
  edge_type: EdgeType;
  strength: EvidenceStrength;
  claim_a: string;
  claim_b: string;
  account_a: string;
  account_b: string;
  shared_record_id: string;
  shared_detail: string;
  adverse_weight: boolean;
  explanation: string;
}

export interface AuditEvent {
  event_id: string;
  timestamp: string;
  tool_name: string;
  input_summary: string;
  returned_record_ids: string[];
  matching_facts: string[];
  policy_applied: string | null;
  outcome: string;
  origin?: 'model_tool_call' | 'deterministic_check' | 'human_action' | 'evidence_update';
  run_id?: string | null;
  revision?: number | null;
}

export interface CaseAssessment {
  claim_id: string;
  revision: number;
  decision_version?: number;
  recommendation: Recommendation;
  confidence: ConfidenceLabel;
  confidence_reason: string;
  lifecycle: LifecycleStatus;
  requires_human_review: boolean;
  review_reason: string | null;
  summary: string;
  agent_explanation?: string | null;
  rejected_notes?: string[];
  next_step: string;
  matched_transaction_id: string | null;
  field_checks: FieldCheck[];
  citations: Citation[];
  missing_fields: string[];
  conflicting_fields: string[];
  related_claim_ids: string[];
  related_edge_ids: string[];
  tool_sources_used: string[];
  execution_origin?: 'live_tools' | 'live_no_tools' | 'local_only' | 'degraded';
  assessed_at: string;
  mode_label: string;
}

export interface ReuseComponent {
  component_id: string;
  account_ids: string[];
  claim_ids: string[];
  reused_transaction_ids: string[];
  edge_ids: string[];
  summary: string;
}

export interface CaseSummaryItem {
  claim_id: string;
  account_id: string;
  account_label: string;
  merchant_name: string;
  offer_id: string;
  requested_reward_pkr: number;
  declared_amount_pkr: number;
  declared_purchase_date: string;
  submitted_at: string;
  recommendation: Recommendation | null;
  confidence: ConfidenceLabel | null;
  lifecycle: LifecycleStatus;
  requires_human_review: boolean;
  revision: number;
  matched_transaction_id: string | null;
  edge_count: number;
  strong_edge_count: number;
  ambiguous_edge_count: number;
  weak_edge_count: number;
  has_deferred_evidence: boolean;
  summary: string;
}

export interface QueueSummaryStats {
  total_claims: number;
  investigated_count: number;
  clear_count: number;
  review_count: number;
  needs_evidence_count: number;
  ineligible_count: number;
  awaiting_human_review_count: number;
  approved_count: number;
  overridden_count: number;
  reuse_component_count: number;
  strong_edge_count: number;
  ambiguous_edge_count: number;
  weak_contact_edge_count: number;
  total_requested_reward_pkr: number;
}

export interface QueueResponse {
  session_id: string;
  mode: 'gemini' | 'local';
  mode_label: string;
  dataset_seed: string;
  last_investigated_at: string | null;
  stats: QueueSummaryStats;
  claims: CaseSummaryItem[];
  reuse_components: ReuseComponent[];
  edges: RelationshipEdge[];
}

export interface EvidenceUpdateRecord {
  update_id: string;
  claim_id: string;
  source: string;
  added_at: string;
  description: string;
  payload: Record<string, unknown>;
}

export interface ReviewActionRecord {
  action_id: string;
  claim_id: string;
  revision_reviewed: number;
  action: 'APPROVE' | 'OVERRIDE' | 'REQUEST_EVIDENCE';
  actor: string;
  reason: string;
  new_lifecycle: LifecycleStatus;
  timestamp: string;
}

export interface CaseDetailResponse {
  session_id: string;
  claim: ClaimRecord;
  account: Account;
  offer: OfferTerm;
  matched_transaction: MerchantTransaction | null;
  current_assessment: CaseAssessment | null;
  assessment_history: CaseAssessment[];
  related_edges: RelationshipEdge[];
  evidence_updates: EvidenceUpdateRecord[];
  review_history: ReviewActionRecord[];
  audit_events: AuditEvent[];
  available_deferred_evidence: boolean;
}

export interface EvidenceUpdateResponse {
  session_id: string;
  claim_id: string;
  evidence_update: EvidenceUpdateRecord;
  affected_claim_ids: string[];
  before_assessments: Record<string, CaseAssessment>;
  after_assessments: Record<string, CaseAssessment>;
  tool_events: AuditEvent[];
  stats: QueueSummaryStats;
  edges: RelationshipEdge[];
  reuse_components: ReuseComponent[];
  change_summary: string;
}

export interface ReviewActionResponse {
  session_id: string;
  claim_id: string;
  duplicate_ignored: boolean;
  review_action: ReviewActionRecord | null;
  current_assessment: CaseAssessment;
  stats: QueueSummaryStats;
}

export interface BatchInvestigationResponse {
  session_id: string;
  request_id: string;
  mode: 'gemini' | 'local';
  mode_label: string;
  execution_status?: 'live_tools' | 'live_no_tools' | 'local_only' | 'degraded';
  model_used: string | null;
  model_tool_call_count?: number;
  deterministic_check_count?: number;
  investigated_count: number;
  error_count: number;
  errors: string[];
  rejected_notes?: string[];
  tool_events: AuditEvent[];
  stats: QueueSummaryStats;
  reuse_components: ReuseComponent[];
  edges: RelationshipEdge[];
  assessments: CaseAssessment[];
  started_at: string;
  completed_at: string;
}

export interface ReceiptCompareCandidate {
  claim_id: string;
  account_id: string;
  transaction_id: string | null;
  merchant_name: string;
  branch_id: string | null;
  invoice_ref: string;
  amount_pkr: number;
  purchase_date: string;
  recommendation: Recommendation | null;
  match_reasons: string[];
  differences: string[];
  severity: 'EXACT_MATCH' | 'PARTIAL_MATCH' | 'AMOUNT_ONLY';
}

export interface ReceiptCompareResponse {
  session_id: string;
  candidate_count: number;
  candidates: ReceiptCompareCandidate[];
  matched_ledger_transaction_ids: string[];
  summary: string;
  disclaimer: string;
}

export interface AuditLogResponse {
  session_id: string;
  event_count: number;
  events: AuditEvent[];
}
