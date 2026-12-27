"""Phase 5.6 tests: concurrent review locking, repeated/distinct idempotency keys, and rules-only recheck labeling."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor

from fastapi.testclient import TestClient

from backend.main import app

client = TestClient(app)


def test_concurrent_review_distinct_keys_allows_exactly_one() -> None:
    headers = {"X-Session-Id": "p56-conc-distinct"}
    inv = client.post("/api/investigate", headers=headers, json={})
    assert inv.status_code == 200

    def fire(idx: int) -> int:
        r = client.post(
            "/api/cases/C014/review",
            headers=headers,
            json={
                "action": "APPROVE" if idx % 2 == 0 else "OVERRIDE",
                "expected_revision": 1,
                "reason": f"Concurrent reviewer decision {idx}",
                "idempotency_key": f"distinct-key-{idx}",
            },
        )
        return r.status_code

    with ThreadPoolExecutor(max_workers=4) as pool:
        statuses = list(pool.map(fire, range(4)))

    assert statuses.count(200) == 1
    assert statuses.count(409) == 3
    c14 = client.get("/api/cases/C014", headers=headers).json()
    assert len(c14["review_history"]) == 1


def test_concurrent_review_same_key_deduplicates_safely() -> None:
    headers = {"X-Session-Id": "p56-conc-same"}
    inv = client.post("/api/investigate", headers=headers, json={})
    assert inv.status_code == 200

    def fire(_: int) -> dict:
        r = client.post(
            "/api/cases/C014/review",
            headers=headers,
            json={
                "action": "APPROVE",
                "expected_revision": 1,
                "reason": "Idempotent retry check",
                "idempotency_key": "shared-idem-key-1",
            },
        )
        assert r.status_code == 200
        return r.json()

    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(fire, range(4)))

    assert sum(1 for r in results if not r["duplicate_ignored"]) == 1
    assert sum(1 for r in results if r["duplicate_ignored"]) == 3
    c14 = client.get("/api/cases/C014", headers=headers).json()
    assert len(c14["review_history"]) == 1


def test_c012_reinvestigation_explicitly_labeled_deterministic() -> None:
    headers = {"X-Session-Id": "p56-c12-origin"}
    client.post("/api/investigate", headers=headers, json={})
    ev = client.post("/api/cases/C012/evidence", headers=headers, json={"use_deferred_record": True})
    assert ev.status_code == 200
    body = ev.json()
    assert "Rules-based reinvestigation" in body["after_assessments"]["C012"]["mode_label"]
    assert body["after_assessments"]["C012"]["execution_origin"] == "local_only"
