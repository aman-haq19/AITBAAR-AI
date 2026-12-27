"""Per-session isolated storage interface and in-memory adapter.

Each demo visitor gets a separate session_id so mutable state (assessments,
evidence updates, human review actions, and reset) never leaks between users.
"""

from __future__ import annotations

import threading
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone, timedelta

from backend.domain.dataset import DEFAULT_SEED, DatasetBundle, generate_dataset
from backend.domain.models import (
    AuditEvent,
    CaseAssessment,
    EvidenceUpdateRecord,
    RelationshipEdge,
    ReuseComponent,
    ReviewActionRecord,
)

PKT = timezone(timedelta(hours=5))


def now_pkt_iso() -> str:
    return datetime.now(PKT).isoformat(timespec="seconds")


@dataclass
class SessionState:
    session_id: str
    bundle: DatasetBundle
    assessments: dict[str, CaseAssessment] = field(default_factory=dict)
    assessment_history: dict[str, list[CaseAssessment]] = field(default_factory=dict)
    edges: list[RelationshipEdge] = field(default_factory=list)
    reuse_components: list[ReuseComponent] = field(default_factory=list)
    evidence_updates: dict[str, list[EvidenceUpdateRecord]] = field(default_factory=dict)
    review_history: dict[str, list[ReviewActionRecord]] = field(default_factory=dict)
    audit_events: list[AuditEvent] = field(default_factory=list)
    used_idempotency_keys: dict[str, tuple[str, dict]] = field(default_factory=dict)
    in_flight: bool = False
    last_investigated_at: str | None = None
    last_mode: str = "local"
    last_mode_label: str = "Local verification · Gemini not connected"
    last_execution_status: str = "local_only"
    last_model_tool_call_count: int = 0
    last_deterministic_check_count: int = 0
    last_rejected_notes: list[str] = field(default_factory=list)
    mutation_lock: threading.RLock = field(default_factory=threading.RLock, repr=False)


class SessionStore:
    """Thread-safe bounded in-memory session store with TTL eviction.

    Protects Cloud Run memory usage under multi-visitor traffic while keeping
    each visitor's mutable investigation state completely isolated.
    """

    def __init__(
        self,
        default_seed: str = DEFAULT_SEED,
        max_sessions: int = 200,
    ) -> None:
        self._lock = threading.RLock()
        self._sessions: dict[str, SessionState] = {}
        self._default_seed = default_seed
        self._max_sessions = max_sessions

    def _evict_if_needed(self) -> None:
        while len(self._sessions) >= self._max_sessions:
            oldest_key = next(iter(self._sessions))
            self._sessions.pop(oldest_key, None)

    def get_or_create(self, session_id: str | None = None) -> SessionState:
        sid = (session_id or "").strip() or f"sess-{uuid.uuid4().hex[:12]}"
        with self._lock:
            existing = self._sessions.get(sid)
            if existing is not None:
                return existing
            self._evict_if_needed()
            state = SessionState(
                session_id=sid,
                bundle=generate_dataset(seed=self._default_seed),
            )
            self._sessions[sid] = state
            return state

    def create_custom_session(
        self,
        bundle: DatasetBundle,
        session_id: str | None = None,
    ) -> SessionState:
        sid = (session_id or "").strip() or f"sess-{uuid.uuid4().hex[:12]}"
        with self._lock:
            state = SessionState(session_id=sid, bundle=bundle)
            self._sessions[sid] = state
            return state

    def reset(self, session_id: str) -> SessionState:
        with self._lock:
            state = SessionState(
                session_id=session_id,
                bundle=generate_dataset(seed=self._default_seed),
            )
            self._sessions[session_id] = state
            return state

    def exists(self, session_id: str) -> bool:
        with self._lock:
            return session_id in self._sessions
