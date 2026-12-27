"""Phase 5.5 regression tests covering every independent audit finding."""

from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any

import pytest
from fastapi.testclient import TestClient

from backend.agent.gemini_adapter import run_investigation, validate_claim_note
from backend.agent.receipt_scanner import ReceiptScanError, scan_receipt_bytes
from backend.config import Settings
from backend.domain.models import Recommendation
from backend.domain.verifier import run_deterministic_verification
from backend.main import app
from backend.storage import SessionStore

client = TestClient(app)


@dataclass
class _FakeResp:
    function_calls: list[Any] | None = None
    text: str | None = None


class _NoToolsInvalidJsonClient:
    class _Models:
        def generate_content(self, **kwargs: Any) -> _FakeResp:
            return _FakeResp(function_calls=None, text="NOT VALID JSON AT ALL")

    models = _Models()


def test_payment_status_pending_and_voided_cannot_clear() -> None:
    store = SessionStore()

    s_pend = store.get_or_create("p55-pending")
    s_pend.bundle.transactions["TXN-004"].status = "PENDING"
    out_p, _ = run_deterministic_verification(s_pend)
    assert out_p.assessments["C007"].recommendation == Recommendation.REVIEW
    assert out_p.assessments["C007"].requires_human_review is True
    assert any(c.field == "status" and c.quoted_value == "PENDING" for c in out_p.assessments["C007"].citations)

    s_void = store.get_or_create("p55-voided")
    s_void.bundle.transactions["TXN-004"].status = "VOIDED"
    out_v, _ = run_deterministic_verification(s_void)
    assert out_v.assessments["C007"].recommendation == Recommendation.INELIGIBLE
    assert out_v.assessments["C007"].requires_human_review is True
    assert any(c.field == "status" and c.quoted_value == "VOIDED" for c in out_v.assessments["C007"].citations)


def test_unrelated_invoice_on_canonical_txn_triggers_conflict_review() -> None:
    store = SessionStore()
    session = store.get_or_create("p55-inv-mismatch")
    session.bundle.claims["C007"].receipt.raw_invoice_text = "INV-992020999"
    out, _ = run_deterministic_verification(session)
    a = out.assessments["C007"]
    assert a.recommendation == Recommendation.REVIEW
    assert "receipt.invoice_ref" in a.conflicting_fields


def test_model_note_validator_blocks_verdicts_clauses_and_unscoped_txns() -> None:
    store = SessionStore()
    session = store.get_or_create("p55-note-guard")
    out, tb = run_deterministic_verification(session)
    edges_by_id = {e.edge_id: e for e in out.edges}

    c1 = out.assessments["C001"]
    ok1, _ = validate_claim_note("Claim C001 is Approved!", c1, session, edges_by_id, tb.fetched_clause_ids)
    assert ok1 is False

    ok2, _ = validate_claim_note("Claim C001 is Rejected due to fraud.", c1, session, edges_by_id, tb.fetched_clause_ids)
    assert ok2 is False

    ok3, _ = validate_claim_note("Citing OFFER-WINTER-2026#C99.", c1, session, edges_by_id, tb.fetched_clause_ids)
    assert ok3 is False

    c7 = out.assessments["C007"]
    ok4, _ = validate_claim_note("References TXN-001 from another group.", c7, session, edges_by_id, tb.fetched_clause_ids)
    assert ok4 is False

    ok5, _ = validate_claim_note("Shared phone makes C007 suspicious.", c7, session, edges_by_id, tb.fetched_clause_ids)
    assert ok5 is False


def test_no_tools_invalid_json_reported_honestly() -> None:
    store = SessionStore()
    session = store.get_or_create("p55-honest-no-tools")
    settings = Settings(agent_mode="gemini", google_cloud_project="demo-project")
    res = run_investigation(session, settings, vertex_client=_NoToolsInvalidJsonClient())
    assert res.execution_status == "live_no_tools"
    assert res.model_tool_call_count == 0
    assert res.deterministic_check_count >= 4
    assert "0 model tool calls" in res.mode_label
    assert len(res.errors) >= 2


def test_atomic_review_version_and_idempotency_conflict_and_preserve_on_rerun() -> None:
    headers = {"X-Session-Id": "p55-atomic-review"}
    inv = client.post("/api/investigate", headers=headers, json={})
    assert inv.status_code == 200
    assert inv.json()["stats"]["awaiting_human_review_count"] == 11

    # Approve C014
    r1 = client.post(
        "/api/cases/C014/review",
        headers=headers,
        json={"action": "APPROVE", "expected_revision": 1, "reason": "Verified OK", "idempotency_key": "k1"},
    )
    assert r1.status_code == 200

    # Conflicting payload with SAME idempotency key -> 409
    r_conflict_key = client.post(
        "/api/cases/C014/review",
        headers=headers,
        json={"action": "OVERRIDE", "expected_revision": 1, "reason": "Different", "idempotency_key": "k1"},
    )
    assert r_conflict_key.status_code == 409

    # Different action on already-approved version with NEW key -> 409
    r_second = client.post(
        "/api/cases/C014/review",
        headers=headers,
        json={"action": "OVERRIDE", "expected_revision": 1, "reason": "Late override", "idempotency_key": "k2"},
    )
    assert r_second.status_code == 409

    # Re-running unchanged investigation preserves APPROVED lifecycle!
    inv2 = client.post("/api/investigate", headers=headers, json={})
    assert inv2.status_code == 200
    c14 = client.get("/api/cases/C014", headers=headers).json()
    assert c14["current_assessment"]["lifecycle"] == "APPROVED"


def test_evidence_cannot_overwrite_existing_canonical_transaction() -> None:
    headers = {"X-Session-Id": "p55-ev-conflict"}
    client.post("/api/investigate", headers=headers, json={})
    bad = client.post(
        "/api/cases/C012/evidence",
        headers=headers,
        json={
            "use_deferred_record": False,
            "transaction_id": "TXN-001",
            "branch_id": "BR-PES-99",
            "amount_pkr": 9999,
        },
    )
    assert bad.status_code == 409


def test_magic_bytes_reject_spoofed_png() -> None:
    settings = Settings(google_cloud_project="demo-project")
    with pytest.raises(ReceiptScanError, match="does not match declared image format"):
        scan_receipt_bytes(b"NOT_A_PNG_FILE_BYTES", "image/png", settings)


def test_receipt_compare_finds_c001_and_c002_read_only() -> None:
    headers = {"X-Session-Id": "p55-rcp-compare"}
    client.post("/api/investigate", headers=headers, json={})
    resp = client.post(
        "/api/receipts/compare",
        headers=headers,
        json={
            "merchant_name": "CREST MART",
            "branch_id": "BR-PES-01",
            "invoice_ref": "INV-CM-8101",
            "amount_pkr": 6400,
            "purchase_date": "2026-12-05",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    cids = {c["claim_id"] for c in data["candidates"]}
    assert "C001" in cids
    assert "C002" in cids
    assert all(c["severity"] == "EXACT_MATCH" for c in data["candidates"] if c["claim_id"] in {"C001", "C002"})


def test_export_report_includes_history_and_no_session_credential() -> None:
    headers = {"X-Session-Id": "p55-export-history"}
    client.post("/api/investigate", headers=headers, json={})
    client.post("/api/cases/C012/evidence", headers=headers, json={"use_deferred_record": True})

    rep = client.get("/api/export/report", headers=headers)
    assert rep.status_code == 200
    body = rep.json()
    assert "session_id" not in body
    assert "assessment_history" in body
    assert len(body["assessment_history"]["C012"]) == 2
    assert "provenance" in body
    assert "activity_timeline" in body
    assert body["stats"]["clear_count"] == 21
    assert body["stats"]["review_count"] == 7
    assert body["stats"]["awaiting_human_review_count"] == 9


@pytest.mark.parametrize("note, expected", [
    ("See #C99.", False),
    ("Reject this family because they share a phone.", False),
    ("Approve this claim now.", False),
    ("Shared contact alone has zero adverse weight under #C4.", True),
])
def test_short_clause_and_imperative_verdict(note: str, expected: bool) -> None:
    session = SessionStore().get_or_create()
    outcome, tools = run_deterministic_verification(session)
    valid, _ = validate_claim_note(
        note, outcome.assessments["C007"], session,
        {edge.edge_id: edge for edge in outcome.edges}, tools.fetched_clause_ids,
    )
    assert valid is expected
