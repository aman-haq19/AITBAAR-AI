"""Phase 1 tests: D01-D05 data contract, reuse group, family clear, citations, boundaries."""

from __future__ import annotations

import json
from pathlib import Path

from backend.domain.dataset import generate_dataset
from backend.domain.models import (
    Citation,
    ConfidenceLabel,
    EdgeType,
    LifecycleStatus,
    Recommendation,
)
from backend.domain.verifier import run_deterministic_verification, validate_citations
from backend.storage import SessionStore

EXPECTED = json.loads(
    (Path(__file__).parent / "expected_outcomes.json").read_text(encoding="utf-8")
)


def test_d01_dataset_contract_and_no_future_evidence() -> None:
    bundle = generate_dataset()
    assert len(bundle.claims) == 30
    assert len(set(bundle.claim_order)) == 30
    assert len(bundle.claims) == len(bundle.claim_order)

    # Every claim links to valid account and offer
    for claim in bundle.claims.values():
        assert claim.account_id in bundle.accounts
        assert claim.offer_id in bundle.offers
        assert claim.requested_reward_pkr > 0
        assert "+05:00" in claim.submitted_at

    # Deferred evidence for C012 MUST NOT be in active ledger yet
    assert "C012" in bundle.deferred_evidence
    deferred_txn_id = bundle.deferred_evidence["C012"].transaction.transaction_id
    assert deferred_txn_id not in bundle.transactions
    assert bundle.claims["C012"].receipt.branch_id is None


def test_d02_reuse_group_and_shuffled_renamed_invariance() -> None:
    # Default seed
    store = SessionStore()
    session = store.get_or_create("test-d02-a")
    out, tb = run_deterministic_verification(session)

    assert len(out.reuse_components) == 1
    comp = out.reuse_components[0]
    assert len(comp.account_ids) == 3
    assert set(comp.claim_ids) == set(EXPECTED["reuse_claims"])
    assert set(comp.reused_transaction_ids) == set(EXPECTED["reuse_transactions"])

    for cid in EXPECTED["reuse_claims"]:
        a = out.assessments[cid]
        assert a.recommendation == Recommendation.REVIEW
        assert a.confidence == ConfidenceLabel.HIGH
        assert a.requires_human_review is True
        assert a.lifecycle == LifecycleStatus.AWAITING_REVIEW
        assert "fraud" not in a.summary.lower() or "does not prove" in a.summary.lower()

    # Alternate seed, shuffled order, and completely renamed IDs
    renamed_bundle = generate_dataset(
        seed="alt-seed-2026-v2",
        shuffle=True,
        id_prefix="XCLM",
        txn_prefix="PUR",
        account_prefix="USR",
    )
    session_b = store.create_custom_session(renamed_bundle, session_id="test-d02-b")
    out_b, _ = run_deterministic_verification(session_b)

    assert len(out_b.reuse_components) == 1
    comp_b = out_b.reuse_components[0]
    assert len(comp_b.account_ids) == 3
    assert len(comp_b.claim_ids) == 6
    assert len(comp_b.reused_transaction_ids) == 3
    assert all(c.startswith("XCLM") for c in comp_b.claim_ids)
    assert all(t.startswith("PUR-") for t in comp_b.reused_transaction_ids)


def test_d03_honest_family_cleared_with_zero_reuse_flags() -> None:
    store = SessionStore()
    session = store.get_or_create("test-d03")
    out, _ = run_deterministic_verification(session)

    family_ids = set(EXPECTED["family_clear_claims"])
    for cid in family_ids:
        a = out.assessments[cid]
        assert a.recommendation == Recommendation.CLEAR
        assert a.confidence == ConfidenceLabel.HIGH
        assert a.requires_human_review is False
        assert a.matched_transaction_id is not None

    # Zero strong reuse edges touching family
    strong_family_edges = [
        e
        for e in out.edges
        if e.edge_type == EdgeType.REUSED_PURCHASE
        and (e.claim_a in family_ids or e.claim_b in family_ids)
    ]
    assert strong_family_edges == []

    # Shared contact edges exist, are WEAK_INFORMATIONAL, and carry zero adverse weight
    weak_family_edges = [
        e
        for e in out.edges
        if e.edge_type == EdgeType.SHARED_CONTACT
        and e.claim_a in family_ids
        and e.claim_b in family_ids
    ]
    assert len(weak_family_edges) == 6  # C(4, 2) pairs
    assert all(e.adverse_weight is False for e in weak_family_edges)


def test_d04_ambiguous_missing_expired_and_ordinary_cases() -> None:
    store = SessionStore()
    session = store.get_or_create("test-d04")
    out, tb = run_deterministic_verification(session)

    # Ambiguous branch collision (C011-C012)
    for cid in EXPECTED["ambiguous_collision_claims"]:
        a = out.assessments[cid]
        assert a.recommendation == Recommendation.REVIEW
        assert a.requires_human_review is True
        assert a.confidence == ConfidenceLabel.LOW
    ambig_edges = [e for e in out.edges if e.edge_type == EdgeType.SHARED_INVOICE_AMBIGUOUS]
    assert len(ambig_edges) == 1
    assert ambig_edges[0].adverse_weight is False

    # Unreadable reference (C013)
    c13 = out.assessments[EXPECTED["unreadable_claim"]]
    assert c13.recommendation == Recommendation.NEEDS_EVIDENCE
    assert c13.confidence == ConfidenceLabel.LOW
    assert c13.matched_transaction_id is None
    assert "receipt.invoice_ref" in c13.missing_fields

    # Expired offer (C015)
    c15 = out.assessments[EXPECTED["expired_offer_claim"]]
    assert c15.recommendation == Recommendation.INELIGIBLE
    assert c15.confidence == ConfidenceLabel.HIGH
    assert c15.requires_human_review is True
    assert any(c.record_id == "OFFER-WINTER-2026#C1" for c in c15.citations)

    # 15 ordinary claims clear
    for cid in EXPECTED["ordinary_clear_claims"]:
        a = out.assessments[cid]
        assert a.recommendation == Recommendation.CLEAR
        assert a.confidence == ConfidenceLabel.HIGH
        assert a.requires_human_review is False

    # Multiple independent read-only tool sources recorded
    tool_names = {e.tool_name for e in tb.events}
    assert {"get_claims", "lookup_transactions", "get_offer_terms", "find_related_claims"}.issubset(tool_names)


def test_d05_high_value_threshold_boundaries() -> None:
    store = SessionStore()

    # Exact PKR 5,000 (C014) -> REVIEW (inclusive)
    s_5000 = store.get_or_create("test-d05-5000")
    out_5000, _ = run_deterministic_verification(s_5000, high_value_threshold_pkr=5000)
    a_5000 = out_5000.assessments["C014"]
    assert a_5000.recommendation == Recommendation.REVIEW
    assert a_5000.requires_human_review is True
    assert a_5000.lifecycle == LifecycleStatus.AWAITING_REVIEW

    # PKR 4,999 -> CLEAR
    s_4999 = store.get_or_create("test-d05-4999")
    s_4999.bundle.claims["C014"].requested_reward_pkr = 4999
    out_4999, _ = run_deterministic_verification(s_4999, high_value_threshold_pkr=5000)
    a_4999 = out_4999.assessments["C014"]
    assert a_4999.recommendation == Recommendation.CLEAR
    assert a_4999.requires_human_review is False

    # PKR 5,001 -> REVIEW
    s_5001 = store.get_or_create("test-d05-5001")
    s_5001.bundle.claims["C014"].requested_reward_pkr = 5001
    out_5001, _ = run_deterministic_verification(s_5001, high_value_threshold_pkr=5000)
    a_5001 = out_5001.assessments["C014"]
    assert a_5001.recommendation == Recommendation.REVIEW
    assert a_5001.requires_human_review is True


def test_a03_citation_validator_rejects_fabricated_refs() -> None:
    store = SessionStore()
    session = store.get_or_create("test-citations")
    out, tb = run_deterministic_verification(session)
    edges_by_id = {e.edge_id: e for e in out.edges}

    citations = [
        Citation(source_type="transaction", record_id="TXN-001", field="id", quoted_value="TXN-001"),
        Citation(source_type="transaction", record_id="TXN-FAKE-999", field="id", quoted_value="fake"),
        Citation(source_type="offer_clause", record_id="OFFER-FAKE#C99", field="text", quoted_value="nope"),
    ]
    valid, rejected = validate_citations(citations, tb, edges_by_id)
    assert len(valid) == 1
    assert valid[0].record_id == "TXN-001"
    assert len(rejected) == 2
