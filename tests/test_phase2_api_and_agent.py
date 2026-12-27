"""Phase 2 tests: FastAPI routes, session isolation, Gemini adapter test doubles."""

from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any

import pytest
from fastapi.testclient import TestClient

from backend.agent.gemini_adapter import GeminiUnavailableError, run_investigation
from backend.config import Settings
from backend.domain.models import AgentModeLabel, Recommendation
from backend.main import app
from backend.storage import SessionStore

client = TestClient(app)


@dataclass
class _FakeFunctionCall:
    name: str
    args: dict[str, Any]


@dataclass
class _FakeResponse:
    function_calls: list[_FakeFunctionCall] | None = None
    text: str | None = None


class _FakeModels:
    def __init__(self, script: list[_FakeResponse]) -> None:
        self._script = list(script)
        self.calls = 0

    def generate_content(self, **kwargs: Any) -> _FakeResponse:
        self.calls += 1
        if not self._script:
            return _FakeResponse(text=json.dumps({"batch_summary": "done", "claim_notes": {}}))
        return self._script.pop(0)


class _FakeVertexClient:
    def __init__(self, script: list[_FakeResponse]) -> None:
        self.models = _FakeModels(script)


class _FailingVertexClient:
    class _BoomModels:
        def generate_content(self, **kwargs: Any) -> Any:
            raise TimeoutError("Simulated Vertex AI timeout")

    models = _BoomModels()


def test_health_and_local_mode_label() -> None:
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["mode"] == "local"
    assert data["mode_label"] == AgentModeLabel.LOCAL_DETERMINISTIC.value
    assert data["high_value_threshold_pkr"] == 5000


def test_queue_investigate_and_case_details() -> None:
    sid = "pytest-api-flow-1"
    headers = {"X-Session-Id": sid}

    q0 = client.get("/api/queue", headers=headers)
    assert q0.status_code == 200
    d0 = q0.json()
    assert d0["stats"]["total_claims"] == 30
    assert d0["stats"]["investigated_count"] == 0

    inv = client.post("/api/investigate", headers=headers, json={})
    assert inv.status_code == 200
    inv_data = inv.json()
    assert inv_data["mode"] == "local"
    assert inv_data["investigated_count"] == 30
    assert inv_data["error_count"] == 0
    stats = inv_data["stats"]
    assert stats["clear_count"] == 19  # 4 family + 15 ordinary
    assert stats["review_count"] == 9  # 6 reuse + 2 collision + 1 high-value
    assert stats["needs_evidence_count"] == 1  # C013
    assert stats["ineligible_count"] == 1  # C015
    assert stats["reuse_component_count"] == 1

    # Flagged reuse claim detail
    c1 = client.get("/api/cases/C001", headers=headers)
    assert c1.status_code == 200
    c1_data = c1.json()
    assert c1_data["current_assessment"]["recommendation"] == "REVIEW"
    assert c1_data["matched_transaction"]["transaction_id"] == "TXN-001"
    assert len(c1_data["related_edges"]) == 1
    assert c1_data["related_edges"][0]["claim_b"] == "C002"
    assert c1_data["related_edges"][0]["adverse_weight"] is True

    # Cleared family claim detail
    c7 = client.get("/api/cases/C007", headers=headers)
    assert c7.status_code == 200
    c7_data = c7.json()
    assert c7_data["current_assessment"]["recommendation"] == "CLEAR"
    assert all(e["adverse_weight"] is False for e in c7_data["related_edges"])

    # Session isolation: second visitor still sees 0 investigated
    q_other = client.get("/api/queue", headers={"X-Session-Id": "pytest-api-flow-2"})
    assert q_other.status_code == 200
    assert q_other.json()["stats"]["investigated_count"] == 0

    # Reset clears only first session
    rst = client.post("/api/session/reset", headers=headers)
    assert rst.status_code == 200
    assert rst.json()["stats"]["investigated_count"] == 0


def test_gemini_adapter_tool_loop_and_ungrounded_note_blocking() -> None:
    store = SessionStore()
    session = store.get_or_create("pytest-gemini-double")
    settings = Settings(
        agent_mode="gemini",
        google_cloud_project="demo-project",
        google_cloud_location="global",
        gemini_model="gemini-2.5-flash",
        max_tool_rounds=6,
    )

    fake_client = _FakeVertexClient(
        [
            _FakeResponse(
                function_calls=[
                    _FakeFunctionCall(name="get_claims", args={}),
                    _FakeFunctionCall(name="get_offer_terms", args={}),
                ]
            ),
            _FakeResponse(
                function_calls=[
                    _FakeFunctionCall(name="lookup_transactions", args={"merchant_ids": ["MER-CREST-MART"]}),
                    _FakeFunctionCall(name="find_related_claims", args={}),
                ]
            ),
            _FakeResponse(
                text=json.dumps(
                    {
                        "batch_summary": "Investigated 30 claims with multi-step lookups.",
                        "claim_notes": {
                            "C001": "Verified reuse on TXN-001.",
                            "C007": "Hallucinated ref TXN-99999 must be blocked.",
                        },
                    }
                )
            ),
        ]
    )

    result = run_investigation(session, settings, vertex_client=fake_client)
    assert result.mode == "gemini"
    assert result.model_used == "gemini-2.5-flash"
    assert fake_client.models.calls == 3
    assert "Agent note: Verified reuse on TXN-001." in result.verification.assessments["C001"].summary
    assert "TXN-99999" not in result.verification.assessments["C007"].summary
    assert any("C007" in err for err in result.errors)
    assert result.verification.assessments["C007"].recommendation == Recommendation.CLEAR


def test_gemini_adapter_propagates_timeout_without_fake_fallback() -> None:
    store = SessionStore()
    session = store.get_or_create("pytest-gemini-timeout")
    settings = Settings(agent_mode="gemini", google_cloud_project="demo-project")

    with pytest.raises(GeminiUnavailableError, match="timeout"):
        run_investigation(session, settings, vertex_client=_FailingVertexClient())
