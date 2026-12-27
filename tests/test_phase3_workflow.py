"""Phase 3 tests: H01-H04 reinvestigation, branch collision resolution, human review gate, idempotency, session isolation."""

from __future__ import annotations

from fastapi.testclient import TestClient

from backend.main import app

client = TestClient(app)


def test_h01_branch_collision_reinvestigation_clears_both_and_preserves_history() -> None:
    sid = "pytest-h01-collision"
    headers = {"X-Session-Id": sid}

    inv = client.post("/api/investigate", headers=headers, json={})
    assert inv.status_code == 200
    assert inv.json()["stats"]["review_count"] == 9
    assert inv.json()["stats"]["clear_count"] == 19

    # Before evidence: C011 and C012 are both REVIEW (ambiguous collision)
    c11_before = client.get("/api/cases/C011", headers=headers).json()
    c12_before = client.get("/api/cases/C012", headers=headers).json()
    assert c11_before["current_assessment"]["recommendation"] == "REVIEW"
    assert c12_before["current_assessment"]["recommendation"] == "REVIEW"
    assert c12_before["available_deferred_evidence"] is True

    # Snapshot an unrelated claim (C001) revision to prove it stays unchanged
    c01_before = client.get("/api/cases/C001", headers=headers).json()
    c01_rev = c01_before["current_assessment"]["revision"]

    # Release deferred branch ledger record for C012
    ev = client.post(
        "/api/cases/C012/evidence",
        headers=headers,
        json={"use_deferred_record": True},
    )
    assert ev.status_code == 200
    ev_data = ev.json()
    assert set(ev_data["affected_claim_ids"]) == {"C011", "C012"}
    assert ev_data["before_assessments"]["C011"]["recommendation"] == "REVIEW"
    assert ev_data["after_assessments"]["C011"]["recommendation"] == "CLEAR"
    assert ev_data["before_assessments"]["C012"]["recommendation"] == "REVIEW"
    assert ev_data["after_assessments"]["C012"]["recommendation"] == "CLEAR"
    assert ev_data["stats"]["ambiguous_edge_count"] == 0
    assert ev_data["stats"]["clear_count"] == 21  # 19 + C011 + C012
    assert ev_data["stats"]["review_count"] == 7  # 6 reuse + 1 high-value

    # History retains both Rev 1 and Rev 2
    c12_after = client.get("/api/cases/C012", headers=headers).json()
    assert c12_after["available_deferred_evidence"] is False
    assert len(c12_after["assessment_history"]) == 2
    assert c12_after["assessment_history"][0]["revision"] == 1
    assert c12_after["assessment_history"][0]["recommendation"] == "REVIEW"
    assert c12_after["assessment_history"][1]["revision"] == 2
    assert c12_after["assessment_history"][1]["recommendation"] == "CLEAR"
    assert len(c12_after["evidence_updates"]) == 1

    # Unrelated claim C001 untouched
    c01_after = client.get("/api/cases/C001", headers=headers).json()
    assert c01_after["current_assessment"]["revision"] == c01_rev
    assert c01_after["current_assessment"]["recommendation"] == "REVIEW"


def test_h02_h03_human_review_gate_override_reason_stale_and_idempotency() -> None:
    sid = "pytest-h02-h03-review"
    headers = {"X-Session-Id": sid}

    inv = client.post("/api/investigate", headers=headers, json={})
    assert inv.status_code == 200

    # High-value claim C014 (PKR 5,000) requires human review
    c14 = client.get("/api/cases/C014", headers=headers).json()
    assert c14["current_assessment"]["recommendation"] == "REVIEW"
    assert c14["current_assessment"]["requires_human_review"] is True
    assert c14["current_assessment"]["lifecycle"] == "AWAITING_REVIEW"

    # OVERRIDE without reason -> 400
    bad_override = client.post(
        "/api/cases/C014/review",
        headers=headers,
        json={"action": "OVERRIDE", "expected_revision": 1, "reason": "   "},
    )
    assert bad_override.status_code == 400

    # Stale revision -> 409
    stale = client.post(
        "/api/cases/C014/review",
        headers=headers,
        json={"action": "APPROVE", "expected_revision": 99, "reason": "Stale test"},
    )
    assert stale.status_code == 409

    # Valid APPROVE with idempotency key
    ok_review = client.post(
        "/api/cases/C014/review",
        headers=headers,
        json={
            "action": "APPROVE",
            "expected_revision": 1,
            "reason": "Verified high-value purchase receipt.",
            "idempotency_key": "idem-c14-1",
        },
    )
    assert ok_review.status_code == 200
    assert ok_review.json()["duplicate_ignored"] is False
    assert ok_review.json()["current_assessment"]["lifecycle"] == "APPROVED"

    # Duplicate submission with same idempotency key ignored cleanly
    dup = client.post(
        "/api/cases/C014/review",
        headers=headers,
        json={
            "action": "APPROVE",
            "expected_revision": 1,
            "reason": "Verified high-value purchase receipt.",
            "idempotency_key": "idem-c14-1",
        },
    )
    assert dup.status_code == 200
    assert dup.json()["duplicate_ignored"] is True

    # Verify history recorded only once
    c14_after = client.get("/api/cases/C014", headers=headers).json()
    assert len(c14_after["review_history"]) == 1

    # Valid OVERRIDE with reason on C015
    ov = client.post(
        "/api/cases/C015/review",
        headers=headers,
        json={
            "action": "OVERRIDE",
            "expected_revision": 1,
            "reason": "Goodwill exception approved by team lead (simulated).",
        },
    )
    assert ov.status_code == 200
    assert ov.json()["current_assessment"]["lifecycle"] == "OVERRIDDEN"


def test_h04_session_isolation_and_reopen_on_new_evidence() -> None:
    s1 = {"X-Session-Id": "pytest-h04-s1"}
    s2 = {"X-Session-Id": "pytest-h04-s2"}

    client.post("/api/investigate", headers=s1, json={})
    client.post("/api/investigate", headers=s2, json={})

    # Approve C012 in session 1
    r = client.post(
        "/api/cases/C012/review",
        headers=s1,
        json={"action": "APPROVE", "expected_revision": 1, "reason": "Holding for branch check"},
    )
    assert r.status_code == 200
    assert r.json()["current_assessment"]["lifecycle"] == "APPROVED"

    # New evidence arrives for C012 in session 1 -> reopens C012 to AWAITING_REVIEW
    ev = client.post("/api/cases/C012/evidence", headers=s1, json={"use_deferred_record": True})
    assert ev.status_code == 200
    assert ev.json()["after_assessments"]["C012"]["lifecycle"] == "AWAITING_REVIEW"
    assert ev.json()["after_assessments"]["C012"]["recommendation"] == "CLEAR"

    # Session 2 must still see C012 as REVIEW with deferred evidence still available
    s2_c12 = client.get("/api/cases/C012", headers=s2).json()
    assert s2_c12["current_assessment"]["recommendation"] == "REVIEW"
    assert s2_c12["available_deferred_evidence"] is True
