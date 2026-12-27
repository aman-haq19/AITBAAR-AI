"""Application configuration loaded from environment variables."""

from __future__ import annotations

import os
from dataclasses import dataclass, field


def _get_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None or raw.strip() == "":
        return default
    try:
        return int(raw.strip())
    except ValueError:
        return default


def _get_list(name: str, default: str) -> list[str]:
    raw = os.getenv(name, default)
    return [item.strip() for item in raw.split(",") if item.strip()]


@dataclass(frozen=True)
class Settings:
    port: int = field(default_factory=lambda: _get_int("PORT", 8000))
    host: str = field(default_factory=lambda: os.getenv("HOST", "127.0.0.1"))
    agent_mode: str = field(
        default_factory=lambda: os.getenv("AGENT_MODE", "auto").strip().lower()
    )
    google_cloud_project: str = field(
        default_factory=lambda: os.getenv("GOOGLE_CLOUD_PROJECT", "").strip()
    )
    google_cloud_location: str = field(
        default_factory=lambda: os.getenv("GOOGLE_CLOUD_LOCATION", "global").strip()
    )
    google_genai_use_enterprise: bool = field(
        default_factory=lambda: os.getenv("GOOGLE_GENAI_USE_ENTERPRISE", "0").strip()
        in {"1", "true", "True", "yes"}
    )
    gemini_model: str = field(
        default_factory=lambda: os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
    )
    max_batch_size: int = field(default_factory=lambda: _get_int("MAX_BATCH_SIZE", 50))
    request_timeout_seconds: int = field(
        default_factory=lambda: _get_int("REQUEST_TIMEOUT_SECONDS", 30)
    )
    max_tool_rounds: int = field(default_factory=lambda: _get_int("MAX_TOOL_ROUNDS", 6))
    high_value_threshold_pkr: int = field(
        default_factory=lambda: _get_int("HIGH_VALUE_THRESHOLD_PKR", 5000)
    )
    cors_origins: list[str] = field(
        default_factory=lambda: _get_list(
            "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
        )
    )

    @property
    def has_vertex_config(self) -> bool:
        return bool(
            self.google_cloud_project
            and self.google_cloud_project != "YOUR_PROJECT_ID"
            and self.google_cloud_location
        )

    @property
    def resolved_agent_mode(self) -> str:
        """Returns 'gemini' only when configured and not forced local."""
        if self.agent_mode == "local":
            return "local"
        if self.agent_mode == "gemini":
            return "gemini"
        return "gemini" if self.has_vertex_config else "local"


def get_settings() -> Settings:
    return Settings()
