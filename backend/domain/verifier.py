"""Deterministic verification engine and policy validator for AITBAAR AI.

Key guarantees:
- Amounts, dates, canonical purchase identity, and reuse graph edges are computed
  strictly in code (never delegated to an LLM or hardcoded by claim ID).
- Shared phone/address tokens carry ZERO adverse weight.
- Invoice number alone is insufficient to prove duplicate use or clearance when
  branch identity or ledger confirmation is missing.
- High-value gate (>= threshold, default PKR 5,000) is enforced server-side.
- Every citation is validated against the actual evidence records fetched.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass

from backend.domain.models import (
    AgentModeLabel,
    CaseAssessment,
    Citation,
    ClaimRecord,
    ConfidenceLabel,
    EdgeType,
    EvidenceStrength,
    FieldCheck,
    LifecycleStatus,
    MerchantTransaction,
    OfferTerm,
    Recommendation,
    RelationshipEdge,
    ReuseComponent,
)
from backend.storage import SessionState, now_pkt_iso
from backend.tools.registry import EvidenceToolbox, is_unreadable_ref, normalize_invoice_ref


@dataclass
class VerificationOutput:
    assessments: dict[str, CaseAssessment]
    edges: list[RelationshipEdge]
    reuse_components: list[ReuseComponent]
    matched_txns: dict[str, MerchantTransaction | None]


def _match_transaction(
    claim: ClaimRecord,
    transactions: dict[str, MerchantTransaction],
) -> tuple[MerchantTransaction | None, str]:
    """Match a claim receipt to a canonical merchant ledger transaction.

    Returns (transaction_or_none, match_reason).
    Requires merchant + branch + transaction_id, OR unique unambiguous match on
    merchant + branch + normalized invoice + amount + purchase_date.
    """
    rcp = claim.receipt
    if is_unreadable_ref(rcp.raw_invoice_text):
        return None, "unreadable_reference"

    # 1. Explicit canonical transaction_id match (must also verify merchant & branch)
    if rcp.claimed_transaction_id:
        tx = transactions.get(rcp.claimed_transaction_id)
        if tx is not None:
            if (
                tx.merchant_id == rcp.merchant_id
                and rcp.branch_id is not None
                and tx.branch_id == rcp.branch_id
            ):
                return tx, "canonical_transaction_id"
            if tx.merchant_id == rcp.merchant_id and rcp.branch_id is None:
                return None, "missing_branch_id"
            return None, "transaction_identity_mismatch"

    # 2. Without branch_id, invoice number alone is insufficient!
    if not rcp.branch_id:
        return None, "missing_branch_id"

    # 3. Exact merchant + branch + normalized invoice + amount + date
    norm_inv = normalize_invoice_ref(rcp.raw_invoice_text)
    candidates = [
        tx
        for tx in transactions.values()
        if tx.merchant_id == rcp.merchant_id
        and tx.branch_id == rcp.branch_id
        and normalize_invoice_ref(tx.invoice_ref) == norm_inv
        and tx.amount_pkr == rcp.declared_amount_pkr
        and tx.purchase_date == rcp.declared_purchase_date
    ]
    if len(candidates) == 1:
        return candidates[0], "canonical_composite_match"
    if len(candidates) > 1:
        return None, "ambiguous_ledger_matches"
    return None, "no_ledger_match"


def _build_edges_and_components(
    session: SessionState,
    matched_txns: dict[str, MerchantTransaction | None],
) -> tuple[list[RelationshipEdge], list[ReuseComponent]]:
    bundle = session.bundle
    claim_ids = bundle.claim_order
    edges: list[RelationshipEdge] = []
    edge_idx = 1

    def next_edge_id() -> str:
        nonlocal edge_idx
        eid = f"EDGE-{edge_idx:03d}"
        edge_idx += 1
        return eid

    for i in range(len(claim_ids)):
        for j in range(i + 1, len(claim_ids)):
            ca = bundle.claims[claim_ids[i]]
            cb = bundle.claims[claim_ids[j]]
            acc_a = bundle.accounts[ca.account_id]
            acc_b = bundle.accounts[cb.account_id]
            tx_a = matched_txns.get(ca.claim_id)
            tx_b = matched_txns.get(cb.claim_id)

            # STRONG: Same verified canonical transaction across two claims
            if tx_a is not None and tx_b is not None and tx_a.transaction_id == tx_b.transaction_id:
                edges.append(
                    RelationshipEdge(
                        edge_id=next_edge_id(),
                        edge_type=EdgeType.REUSED_PURCHASE,
                        strength=EvidenceStrength.STRONG,
                        claim_a=ca.claim_id,
                        claim_b=cb.claim_id,
                        account_a=ca.account_id,
                        account_b=cb.account_id,
                        shared_record_id=tx_a.transaction_id,
                        shared_detail=(
                            f"{tx_a.merchant_name} ({tx_a.branch_id}) · "
                            f"{tx_a.invoice_ref} · PKR {tx_a.amount_pkr:,}"
                        ),
                        adverse_weight=True,
                        explanation=(
                            f"Both claims resolve to the exact same settled transaction "
                            f"{tx_a.transaction_id} (merchant {tx_a.merchant_id}, branch {tx_a.branch_id})."
                        ),
                    )
                )
            else:
                # AMBIGUOUS: Same merchant + normalized invoice, but NOT proven to be
                # the same canonical transaction (e.g., branch or ledger confirmation missing).
                inv_a = normalize_invoice_ref(ca.receipt.raw_invoice_text)
                inv_b = normalize_invoice_ref(cb.receipt.raw_invoice_text)
                if (
                    not is_unreadable_ref(ca.receipt.raw_invoice_text)
                    and not is_unreadable_ref(cb.receipt.raw_invoice_text)
                    and ca.receipt.merchant_id == cb.receipt.merchant_id
                    and inv_a == inv_b
                    and (tx_a is None or tx_b is None)
                ):
                    edges.append(
                        RelationshipEdge(
                            edge_id=next_edge_id(),
                            edge_type=EdgeType.SHARED_INVOICE_AMBIGUOUS,
                            strength=EvidenceStrength.AMBIGUOUS,
                            claim_a=ca.claim_id,
                            claim_b=cb.claim_id,
                            account_a=ca.account_id,
                            account_b=cb.account_id,
                            shared_record_id=f"{ca.receipt.merchant_id}:{ca.receipt.raw_invoice_text}",
                            shared_detail=(
                                f"Invoice {ca.receipt.raw_invoice_text} at {ca.receipt.raw_merchant_name} "
                                f"(branch A={ca.receipt.branch_id or 'MISSING'}, "
                                f"branch B={cb.receipt.branch_id or 'MISSING'})"
                            ),
                            adverse_weight=False,
                            explanation=(
                                "Same merchant and invoice number, but branch or ledger confirmation "
                                "is missing for at least one claim. An invoice number alone cannot "
                                "confirm duplicate use or clearance."
                            ),
                        )
                    )

            # WEAK_INFORMATIONAL: Shared phone or address token (ZERO adverse weight)
            if acc_a.account_id != acc_b.account_id:
                shared_parts: list[str] = []
                if acc_a.phone_token == acc_b.phone_token:
                    shared_parts.append(f"phone token {acc_a.phone_token}")
                if acc_a.address_token == acc_b.address_token:
                    shared_parts.append(f"address token {acc_a.address_token}")
                if shared_parts:
                    edges.append(
                        RelationshipEdge(
                            edge_id=next_edge_id(),
                            edge_type=EdgeType.SHARED_CONTACT,
                            strength=EvidenceStrength.WEAK_INFORMATIONAL,
                            claim_a=ca.claim_id,
                            claim_b=cb.claim_id,
                            account_a=ca.account_id,
                            account_b=cb.account_id,
                            shared_record_id=acc_a.phone_token
                            if acc_a.phone_token == acc_b.phone_token
                            else acc_a.address_token,
                            shared_detail=" & ".join(shared_parts),
                            adverse_weight=False,
                            explanation=(
                                f"Accounts share {' and '.join(shared_parts)}. Under offer policy "
                                "OFFER-WINTER-2026#C4, shared contact details alone carry zero adverse "
                                "weight when purchases are distinct and verified."
                            ),
                        )
                    )

    # Connected components strictly over REUSED_PURCHASE (STRONG) edges
    adj: dict[str, set[str]] = defaultdict(set)
    strong_edges = [e for e in edges if e.edge_type == EdgeType.REUSED_PURCHASE]
    for e in strong_edges:
        adj[e.account_a].add(e.account_b)
        adj[e.account_b].add(e.account_a)

    visited: set[str] = set()
    components: list[ReuseComponent] = []
    comp_idx = 1
    for account_id in sorted(adj.keys()):
        if account_id in visited:
            continue
        stack = [account_id]
        comp_accounts: set[str] = set()
        while stack:
            cur = stack.pop()
            if cur in visited:
                continue
            visited.add(cur)
            comp_accounts.add(cur)
            stack.extend(adj[cur] - visited)

        comp_edges = [
            e
            for e in strong_edges
            if e.account_a in comp_accounts and e.account_b in comp_accounts
        ]
        comp_claims = sorted({cid for e in comp_edges for cid in (e.claim_a, e.claim_b)})
        comp_txns = sorted({e.shared_record_id for e in comp_edges})
        sorted_accounts = sorted(comp_accounts)
        components.append(
            ReuseComponent(
                component_id=f"GRP-{comp_idx:02d}",
                account_ids=sorted_accounts,
                claim_ids=comp_claims,
                reused_transaction_ids=comp_txns,
                edge_ids=[e.edge_id for e in comp_edges],
                summary=(
                    f"{len(sorted_accounts)} linked accounts sharing {len(comp_txns)} canonical "
                    f"purchase(s) across {len(comp_claims)} claim(s). Routed for human review; "
                    "no account is accused of proven fraud."
                ),
            )
        )
        comp_idx += 1

    return edges, components


def validate_citations(
    citations: list[Citation],
    toolbox: EvidenceToolbox,
    edges_by_id: dict[str, RelationshipEdge],
) -> tuple[list[Citation], list[str]]:
    """Reject any citation whose record_id was not actually fetched/computed."""
    valid: list[Citation] = []
    rejected: list[str] = []
    for c in citations:
        ok = False
        if c.source_type == "claim" and c.record_id in toolbox.fetched_claim_ids:
            ok = True
        elif c.source_type == "receipt" and c.record_id in toolbox.fetched_receipt_ids:
            ok = True
        elif c.source_type == "transaction" and c.record_id in toolbox.fetched_transaction_ids:
            ok = True
        elif c.source_type == "offer_clause" and c.record_id in toolbox.fetched_clause_ids:
            ok = True
        elif c.source_type == "edge" and c.record_id in edges_by_id:
            ok = True
        if ok:
            valid.append(c)
        else:
            rejected.append(f"{c.source_type}:{c.record_id}")
    return valid, rejected


def _find_clause(offer: OfferTerm, suffix: str) -> tuple[str, str]:
    for clause in offer.clauses:
        if clause.clause_id.endswith(suffix):
            return clause.clause_id, clause.text
    return offer.offer_id, offer.title


def run_deterministic_verification(
    session: SessionState,
    high_value_threshold_pkr: int = 5000,
    mode_label: str = AgentModeLabel.LOCAL_DETERMINISTIC.value,
    claim_ids: list[str] | None = None,
    toolbox: EvidenceToolbox | None = None,
    execution_origin: str = "local_only",
    preserve_reviewed_lifecycle: bool = False,
) -> tuple[VerificationOutput, EvidenceToolbox]:
    """Execute read-only tools and evaluate every claim deterministically."""
    tb = toolbox or EvidenceToolbox(session, default_origin="deterministic_check")
    bundle = session.bundle

    # Step 1: Ensure independent read-only sources are fetched (tagged as
    # deterministic_check so model-requested calls are never overstated).
    prev_origin = tb.default_origin
    tb.default_origin = "deterministic_check"
    try:
        target_set = set(claim_ids or bundle.claim_order)
        if not target_set.issubset(tb.fetched_claim_ids):
            tb.get_claims(None)
        missing_txns = {
            bundle.claims[cid].receipt.claimed_transaction_id
            for cid in bundle.claim_order
            if bundle.claims[cid].receipt.claimed_transaction_id
            and bundle.claims[cid].receipt.claimed_transaction_id in bundle.transactions
        } - tb.fetched_transaction_ids
        if not tb.fetched_transaction_ids or missing_txns:
            tb.lookup_transactions(None)
        if not tb.fetched_offer_ids:
            tb.get_offer_terms(None)
        if not tb.find_related_called:
            tb.find_related_claims(claim_ids)
    finally:
        tb.default_origin = prev_origin

    matched_txns: dict[str, MerchantTransaction | None] = {}
    match_reasons: dict[str, str] = {}
    for cid in bundle.claim_order:
        claim = bundle.claims[cid]
        tx, reason = _match_transaction(claim, bundle.transactions)
        matched_txns[cid] = tx
        match_reasons[cid] = reason

    edges, reuse_components = _build_edges_and_components(session, matched_txns)
    edges_by_id = {e.edge_id: e for e in edges}
    edges_by_claim: dict[str, list[RelationshipEdge]] = defaultdict(list)
    for e in edges:
        edges_by_claim[e.claim_a].append(e)
        edges_by_claim[e.claim_b].append(e)

    target_ids = [cid for cid in (claim_ids or bundle.claim_order) if cid in bundle.claims]
    assessments: dict[str, CaseAssessment] = {}
    timestamp = now_pkt_iso()

    for cid in target_ids:
        claim = bundle.claims[cid]
        rcp = claim.receipt
        offer = bundle.offers[claim.offer_id]
        tx = matched_txns[cid]
        m_reason = match_reasons[cid]
        claim_edges = edges_by_claim[cid]

        strong_edges = [e for e in claim_edges if e.edge_type == EdgeType.REUSED_PURCHASE]
        ambig_edges = [e for e in claim_edges if e.edge_type == EdgeType.SHARED_INVOICE_AMBIGUOUS]
        weak_edges = [e for e in claim_edges if e.edge_type == EdgeType.SHARED_CONTACT]

        field_checks: list[FieldCheck] = []
        citations: list[Citation] = []
        missing_fields: list[str] = []
        conflicting_fields: list[str] = []

        # Always cite the claim and receipt
        citations.append(
            Citation(
                source_type="claim",
                record_id=claim.claim_id,
                field="requested_reward_pkr",
                quoted_value=f"PKR {claim.requested_reward_pkr:,}",
                supports="CONTEXT",
            )
        )

        # Receipt reference check
        if m_reason == "unreadable_reference":
            missing_fields.append("receipt.invoice_ref")
            missing_fields.append("receipt.branch_id")
            missing_fields.append("merchant_ledger.transaction_id")
            field_checks.append(
                FieldCheck(
                    field_name="Invoice Reference",
                    status="MISSING",
                    claim_value=rcp.raw_invoice_text,
                    ledger_value=None,
                    record_ref=rcp.receipt_id,
                    note="Receipt reference is unreadable; no reliable merchant ledger match is possible.",
                )
            )
            citations.append(
                Citation(
                    source_type="receipt",
                    record_id=rcp.receipt_id,
                    field="raw_invoice_text",
                    quoted_value=rcp.raw_invoice_text,
                    supports="AGAINST",
                )
            )
        elif tx is None:
            if not rcp.branch_id:
                missing_fields.append("receipt.branch_id")
            missing_fields.append("merchant_ledger.transaction_id")
            field_checks.append(
                FieldCheck(
                    field_name="Branch & Ledger Identity",
                    status="MISSING",
                    claim_value=rcp.branch_id or "MISSING",
                    ledger_value=None,
                    record_ref=rcp.receipt_id,
                    note=(
                        "Branch ID or settled ledger confirmation is missing. "
                        "Invoice number alone cannot verify uniqueness."
                    ),
                )
            )
            citations.append(
                Citation(
                    source_type="receipt",
                    record_id=rcp.receipt_id,
                    field="branch_id",
                    quoted_value=rcp.branch_id or "MISSING",
                    supports="AGAINST",
                )
            )
        else:
            field_checks.append(
                FieldCheck(
                    field_name="Merchant & Branch Identity",
                    status="MATCHED",
                    claim_value=f"{rcp.merchant_id} / {rcp.branch_id}",
                    ledger_value=f"{tx.merchant_id} / {tx.branch_id}",
                    record_ref=tx.transaction_id,
                    note=f"Matched canonical transaction {tx.transaction_id} ({tx.branch_name}).",
                )
            )
            # Invoice normalization check — unrelated invoice on same canonical ID is a CONFLICT!
            norm_match = normalize_invoice_ref(rcp.raw_invoice_text) == normalize_invoice_ref(tx.invoice_ref)
            is_known_format_variant = rcp.format_variant in {"reformatted_copy", "abbreviated_copy"}
            if norm_match:
                inv_status = "MATCHED"
                inv_note = "Exact/normalized invoice match."
            elif is_known_format_variant:
                inv_status = "INFO"
                inv_note = f"Formatting variant '{rcp.format_variant}' resolved via canonical ID {tx.transaction_id}."
            else:
                inv_status = "CONFLICTING"
                inv_note = (
                    f"Receipt invoice '{rcp.raw_invoice_text}' conflicts with ledger invoice "
                    f"'{tx.invoice_ref}' on transaction {tx.transaction_id}."
                )
                conflicting_fields.append("receipt.invoice_ref")
            field_checks.append(
                FieldCheck(
                    field_name="Invoice Reference",
                    status=inv_status,
                    claim_value=rcp.raw_invoice_text,
                    ledger_value=tx.invoice_ref,
                    record_ref=tx.transaction_id,
                    note=inv_note,
                )
            )
            # Transaction settlement status check — ONLY SETTLED purchases can clear!
            if tx.status == "SETTLED":
                field_checks.append(
                    FieldCheck(
                        field_name="Settlement Status",
                        status="MATCHED",
                        claim_value="SETTLED (required)",
                        ledger_value=tx.status,
                        record_ref=tx.transaction_id,
                        note="Merchant ledger confirms transaction is SETTLED.",
                    )
                )
            elif tx.status == "VOIDED":
                conflicting_fields.append("transaction.status")
                field_checks.append(
                    FieldCheck(
                        field_name="Settlement Status",
                        status="CONFLICTING",
                        claim_value="SETTLED (required)",
                        ledger_value=tx.status,
                        record_ref=tx.transaction_id,
                        note="Transaction is VOIDED in the merchant ledger and is ineligible for reward.",
                    )
                )
            else:
                conflicting_fields.append("transaction.status")
                field_checks.append(
                    FieldCheck(
                        field_name="Settlement Status",
                        status="CONFLICTING",
                        claim_value="SETTLED (required)",
                        ledger_value=tx.status,
                        record_ref=tx.transaction_id,
                        note=f"Transaction status is '{tx.status}', not SETTLED. Routed for human review.",
                    )
                )
            # Participating merchant eligibility check
            merchant_ok = rcp.merchant_id in offer.eligible_merchants
            if not merchant_ok:
                conflicting_fields.append("offer.eligible_merchants")
            field_checks.append(
                FieldCheck(
                    field_name="Participating Merchant",
                    status="MATCHED" if merchant_ok else "CONFLICTING",
                    claim_value=rcp.merchant_id,
                    ledger_value="In offer merchant list" if merchant_ok else "Not participating",
                    record_ref=offer.offer_id,
                    note=(
                        "Merchant participates in this offer."
                        if merchant_ok
                        else f"Merchant {rcp.merchant_id} is not eligible under {offer.offer_id}."
                    ),
                )
            )
            # Amount check
            amt_ok = rcp.declared_amount_pkr == tx.amount_pkr
            field_checks.append(
                FieldCheck(
                    field_name="Purchase Amount",
                    status="MATCHED" if amt_ok else "CONFLICTING",
                    claim_value=f"PKR {rcp.declared_amount_pkr:,}",
                    ledger_value=f"PKR {tx.amount_pkr:,}",
                    record_ref=tx.transaction_id,
                    note="Receipt amount matches settled merchant ledger." if amt_ok else "Amount differs from ledger.",
                )
            )
            if not amt_ok:
                conflicting_fields.append("receipt.amount_pkr")
            # Date check
            date_ok = rcp.declared_purchase_date == tx.purchase_date
            field_checks.append(
                FieldCheck(
                    field_name="Purchase Date",
                    status="MATCHED" if date_ok else "CONFLICTING",
                    claim_value=rcp.declared_purchase_date,
                    ledger_value=tx.purchase_date,
                    record_ref=tx.transaction_id,
                    note="Receipt date matches settled ledger." if date_ok else "Date differs from ledger.",
                )
            )
            if not date_ok:
                conflicting_fields.append("receipt.purchase_date")
            citations.append(
                Citation(
                    source_type="transaction",
                    record_id=tx.transaction_id,
                    field="canonical_identity",
                    quoted_value=f"{tx.merchant_id}/{tx.branch_id}/{tx.invoice_ref} · PKR {tx.amount_pkr:,} · {tx.purchase_date}",
                    supports="FOR",
                )
            )

        # Policy checks
        effective_date = tx.purchase_date if tx else rcp.declared_purchase_date
        effective_amount = tx.amount_pkr if tx else rcp.declared_amount_pkr
        in_window = offer.valid_from <= effective_date <= offer.valid_to
        meets_min_spend = effective_amount >= offer.min_spend_pkr
        is_high_value = claim.requested_reward_pkr >= high_value_threshold_pkr

        c1_id, c1_text = _find_clause(offer, "#C1")
        c2_id, c2_text = _find_clause(offer, "#C2")
        c3_id, c3_text = _find_clause(offer, "#C3")
        c4_id, c4_text = _find_clause(offer, "#C4")
        c5_id, c5_text = _find_clause(offer, "#C5")

        field_checks.append(
            FieldCheck(
                field_name="Offer Validity Window",
                status="MATCHED" if in_window else "CONFLICTING",
                claim_value=effective_date,
                ledger_value=f"{offer.valid_from} to {offer.valid_to}",
                record_ref=c1_id,
                note="Purchase date falls inside offer window." if in_window else "Purchase date is outside offer validity.",
            )
        )
        field_checks.append(
            FieldCheck(
                field_name="Minimum Spend",
                status="MATCHED" if meets_min_spend else "CONFLICTING",
                claim_value=f"PKR {effective_amount:,}",
                ledger_value=f">= PKR {offer.min_spend_pkr:,}",
                record_ref=c2_id,
                note="Spend meets minimum requirement." if meets_min_spend else "Spend is below minimum threshold.",
            )
        )

        # Shared contact note (informational only — ZERO adverse weight)
        if weak_edges and not strong_edges:
            field_checks.append(
                FieldCheck(
                    field_name="Shared Household Contact",
                    status="INFO",
                    claim_value=f"{len(weak_edges)} linked account(s)",
                    ledger_value="Distinct verified purchases",
                    record_ref=c4_id,
                    note="Shared phone/address carries zero adverse weight under policy C4.",
                )
            )
            citations.append(
                Citation(
                    source_type="offer_clause",
                    record_id=c4_id,
                    field="text",
                    quoted_value=c4_text,
                    supports="FOR",
                )
            )

        # Reuse or ambiguous invoice edges
        for e in strong_edges:
            conflicting_fields.append(f"reuse:{e.shared_record_id}")
            citations.append(
                Citation(
                    source_type="edge",
                    record_id=e.edge_id,
                    field="reused_transaction",
                    quoted_value=f"{e.claim_a} and {e.claim_b} both reference {e.shared_record_id}",
                    supports="AGAINST",
                )
            )
        for e in ambig_edges:
            conflicting_fields.append(f"invoice_collision:{e.shared_record_id}")
            citations.append(
                Citation(
                    source_type="edge",
                    record_id=e.edge_id,
                    field="ambiguous_invoice",
                    quoted_value=e.shared_detail,
                    supports="AGAINST",
                )
            )

        # Determine Recommendation, Confidence, and Lifecycle
        if m_reason == "unreadable_reference":
            recommendation = Recommendation.NEEDS_EVIDENCE
            confidence = ConfidenceLabel.LOW
            confidence_reason = "Receipt reference is unreadable and cannot be matched to the merchant ledger."
            lifecycle = LifecycleStatus.AWAITING_REVIEW
            requires_human = True
            review_reason = "Unreadable receipt requires clearer proof or manual lookup."
            summary = "Cannot verify purchase because the invoice reference is unreadable. Request a clearer receipt before any decision."
            next_step = "Request a legible receipt image or merchant-issued transaction ID."
        elif strong_edges:
            linked_claims = sorted({c for e in strong_edges for c in (e.claim_a, e.claim_b) if c != cid})
            recommendation = Recommendation.REVIEW
            confidence = ConfidenceLabel.HIGH
            confidence_reason = (
                "Both claims map to the exact same verified canonical merchant transaction "
                f"({tx.transaction_id if tx else 'N/A'})."
            )
            lifecycle = LifecycleStatus.AWAITING_REVIEW
            requires_human = True
            review_reason = f"Canonical purchase reused across claim(s): {', '.join(linked_claims)}."
            summary = (
                f"Transaction {tx.transaction_id if tx else ''} is also referenced by {', '.join(linked_claims)}. "
                "Flagged for human review under single-reward policy; this does not prove intent or fraud."
            )
            next_step = "Reviewer inspects the paired receipts and merchant record, then decides whether to approve, override, or request evidence."
            citations.append(
                Citation(
                    source_type="offer_clause",
                    record_id=c3_id,
                    field="text",
                    quoted_value=c3_text,
                    supports="AGAINST",
                )
            )
        elif ambig_edges or tx is None:
            recommendation = Recommendation.REVIEW
            confidence = ConfidenceLabel.LOW
            confidence_reason = (
                "Merchant invoice number matches another claim, but branch ID or settled ledger confirmation is missing."
                if ambig_edges
                else "Settled merchant ledger confirmation is missing."
            )
            lifecycle = LifecycleStatus.AWAITING_REVIEW
            requires_human = True
            review_reason = (
                "Ambiguous invoice collision requires branch-level merchant ledger verification."
                if ambig_edges
                else "Missing branch/ledger confirmation requires manual verification."
            )
            summary = (
                "Invoice number alone is insufficient to confirm duplicate use or clear the claim. "
                "Hold for review until branch-level merchant ledger confirmation arrives."
            )
            next_step = "Obtain branch code and settled merchant transaction record, then reinvestigate."
        elif tx is not None and tx.status == "VOIDED":
            recommendation = Recommendation.INELIGIBLE
            confidence = ConfidenceLabel.HIGH
            confidence_reason = f"Merchant ledger transaction {tx.transaction_id} has status VOIDED."
            lifecycle = LifecycleStatus.AWAITING_REVIEW
            requires_human = True
            review_reason = f"Transaction {tx.transaction_id} is VOIDED; human confirmation required before final action."
            summary = (
                f"Transaction {tx.transaction_id} is VOIDED in the merchant ledger and does not qualify for a reward. "
                "Recommend ineligible pending human confirmation."
            )
            next_step = "Reviewer confirms ineligible status citing VOIDED transaction record."
            citations.append(
                Citation(
                    source_type="transaction",
                    record_id=tx.transaction_id,
                    field="status",
                    quoted_value="VOIDED",
                    supports="AGAINST",
                )
            )
        elif tx is not None and tx.status != "SETTLED":
            recommendation = Recommendation.REVIEW
            confidence = ConfidenceLabel.MEDIUM
            confidence_reason = (
                f"Merchant ledger transaction {tx.transaction_id} has status '{tx.status}' rather than SETTLED."
            )
            lifecycle = LifecycleStatus.AWAITING_REVIEW
            requires_human = True
            review_reason = f"Non-settled transaction status ({tx.status}) requires human review."
            summary = (
                f"Transaction {tx.transaction_id} is currently '{tx.status}' (not SETTLED). "
                "Cannot recommend clear until settlement is verified."
            )
            next_step = "Hold for review and re-verify once merchant settlement status updates."
            citations.append(
                Citation(
                    source_type="transaction",
                    record_id=tx.transaction_id,
                    field="status",
                    quoted_value=tx.status,
                    supports="AGAINST",
                )
            )
        elif rcp.merchant_id not in offer.eligible_merchants:
            recommendation = Recommendation.INELIGIBLE
            confidence = ConfidenceLabel.HIGH
            confidence_reason = f"Merchant {rcp.merchant_id} is not listed as eligible under {offer.offer_id}."
            lifecycle = LifecycleStatus.AWAITING_REVIEW
            requires_human = True
            review_reason = "Human confirmation required before finalizing an ineligible decision."
            summary = f"Merchant {rcp.merchant_id} is not eligible under {offer.offer_id}."
            next_step = "Reviewer confirms ineligible status citing participating merchant list."
        elif not in_window:
            recommendation = Recommendation.INELIGIBLE
            confidence = ConfidenceLabel.HIGH
            confidence_reason = f"Verified ledger purchase date ({effective_date}) is outside offer window ({offer.valid_from} to {offer.valid_to})."
            lifecycle = LifecycleStatus.AWAITING_REVIEW
            requires_human = True
            review_reason = "Human confirmation required before finalizing an ineligible decision."
            summary = (
                f"Purchase on {effective_date} falls outside {offer.offer_id} validity "
                f"({offer.valid_from} to {offer.valid_to}). Recommend ineligible pending reviewer confirmation."
            )
            next_step = "Reviewer confirms ineligible status citing clause C1 or overrides with documented reason."
            citations.append(
                Citation(
                    source_type="offer_clause",
                    record_id=c1_id,
                    field="text",
                    quoted_value=c1_text,
                    supports="AGAINST",
                )
            )
        elif not meets_min_spend:
            recommendation = Recommendation.INELIGIBLE
            confidence = ConfidenceLabel.HIGH
            confidence_reason = f"Verified purchase amount (PKR {effective_amount:,}) is below minimum PKR {offer.min_spend_pkr:,}."
            lifecycle = LifecycleStatus.AWAITING_REVIEW
            requires_human = True
            review_reason = "Human confirmation required before finalizing an ineligible decision."
            summary = (
                f"Purchase total PKR {effective_amount:,} is below the PKR {offer.min_spend_pkr:,} minimum spend."
            )
            next_step = "Reviewer confirms ineligible status citing clause C2."
            citations.append(
                Citation(
                    source_type="offer_clause",
                    record_id=c2_id,
                    field="text",
                    quoted_value=c2_text,
                    supports="AGAINST",
                )
            )
        elif conflicting_fields:
            recommendation = Recommendation.REVIEW
            confidence = ConfidenceLabel.MEDIUM
            confidence_reason = (
                f"Conflicting field(s) detected against settled merchant ledger: {', '.join(sorted(set(conflicting_fields)))}."
            )
            lifecycle = LifecycleStatus.AWAITING_REVIEW
            requires_human = True
            review_reason = f"Conflicting fields: {', '.join(sorted(set(conflicting_fields)))}."
            summary = (
                f"Source records disagree on {', '.join(sorted(set(conflicting_fields)))}. "
                "Routed to human reviewer; no automated clearance issued."
            )
            next_step = "Reviewer reconciles receipt copy against merchant ledger."
        elif is_high_value:
            recommendation = Recommendation.REVIEW
            confidence = ConfidenceLabel.HIGH
            confidence_reason = (
                f"Purchase {tx.transaction_id} is verified and unique, but requested reward "
                f"PKR {claim.requested_reward_pkr:,} meets/exceeds the PKR {high_value_threshold_pkr:,} review gate."
            )
            lifecycle = LifecycleStatus.AWAITING_REVIEW
            requires_human = True
            review_reason = f"Inclusive high-value gate (>= PKR {high_value_threshold_pkr:,})."
            summary = (
                f"Verified unique purchase ({tx.transaction_id}) inside offer window, "
                f"but reward PKR {claim.requested_reward_pkr:,} requires explicit human approval."
            )
            next_step = "Human reviewer confirms approval or requests additional evidence."
            citations.append(
                Citation(
                    source_type="offer_clause",
                    record_id=c5_id,
                    field="text",
                    quoted_value=c5_text,
                    supports="AGAINST",
                )
            )
        else:
            recommendation = Recommendation.CLEAR
            confidence = ConfidenceLabel.HIGH
            confidence_reason = (
                f"Verified unique canonical transaction ({tx.transaction_id}) matches receipt amount, "
                "date, merchant, branch, and active offer terms."
            )
            lifecycle = LifecycleStatus.OPEN
            requires_human = False
            review_reason = None
            if weak_edges:
                summary = (
                    f"Recommended CLEAR (not yet paid/approved — simulated demo). Distinct verified transaction "
                    f"{tx.transaction_id}. Shared household phone/address carries zero adverse weight under policy C4."
                )
            else:
                summary = (
                    f"Recommended CLEAR (not yet paid/approved — simulated demo). Verified unique purchase "
                    f"{tx.transaction_id} meets all {offer.offer_id} terms and is below the PKR {high_value_threshold_pkr:,} gate."
                )
            next_step = "Eligible for simulated reward clearance (no real payout executed in demo)."
            citations.append(
                Citation(
                    source_type="offer_clause",
                    record_id=c3_id,
                    field="text",
                    quoted_value=c3_text,
                    supports="FOR",
                )
            )

        # Validate every citation against fetched tool output
        valid_citations, _rejected = validate_citations(citations, tb, edges_by_id)

        prev = session.assessments.get(cid)
        next_rev = (prev.revision + 1) if prev else 1
        next_decision_ver = (prev.decision_version + 1) if prev else 1

        # Preserve prior human decision (APPROVED / OVERRIDDEN) if re-running an
        # unchanged recommendation with preserve_reviewed_lifecycle=True.
        if (
            preserve_reviewed_lifecycle
            and prev is not None
            and prev.lifecycle in {LifecycleStatus.APPROVED, LifecycleStatus.OVERRIDDEN}
            and prev.recommendation == recommendation
            and prev.matched_transaction_id == (tx.transaction_id if tx else None)
        ):
            lifecycle = prev.lifecycle
            requires_human = False
            review_reason = prev.review_reason
            next_rev = prev.revision
            next_decision_ver = prev.decision_version

        assessments[cid] = CaseAssessment(
            claim_id=cid,
            revision=next_rev,
            decision_version=next_decision_ver,
            recommendation=recommendation,
            confidence=confidence,
            confidence_reason=confidence_reason,
            lifecycle=lifecycle,
            requires_human_review=requires_human,
            review_reason=review_reason,
            summary=summary,
            next_step=next_step,
            matched_transaction_id=tx.transaction_id if tx else None,
            field_checks=field_checks,
            citations=valid_citations,
            missing_fields=sorted(set(missing_fields)),
            conflicting_fields=sorted(set(conflicting_fields)),
            related_claim_ids=sorted({c for e in claim_edges for c in (e.claim_a, e.claim_b) if c != cid}),
            related_edge_ids=[e.edge_id for e in claim_edges],
            tool_sources_used=["get_claims", "lookup_transactions", "get_offer_terms", "find_related_claims"],
            execution_origin=execution_origin,  # type: ignore[arg-type]
            assessed_at=timestamp,
            mode_label=mode_label,
        )

    return (
        VerificationOutput(
            assessments=assessments,
            edges=edges,
            reuse_components=reuse_components,
            matched_txns=matched_txns,
        ),
        tb,
    )
