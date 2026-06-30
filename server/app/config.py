"""Runtime configuration, sourced from environment variables."""

from __future__ import annotations

import os
from pathlib import Path

_DEFAULT_DB = Path(__file__).resolve().parent.parent / "deepresearch.db"


class Settings:
    """Process settings. Read once at import; override via env for tests."""

    def __init__(self) -> None:
        self.db_path: Path = Path(os.getenv("DEEPRESEARCH_DB", str(_DEFAULT_DB)))
        # Comma-separated CORS origins; defaults to the Vite dev server.
        self.cors_origins: list[str] = [
            o.strip()
            for o in os.getenv("DEEPRESEARCH_CORS", "http://localhost:5173").split(",")
            if o.strip()
        ]
        self.log_level: str = os.getenv("DEEPRESEARCH_LOG_LEVEL", "INFO").upper()
        # Per-step delay for the stub engine runner (seconds); 0 in tests.
        self.stub_step_delay: float = float(
            os.getenv("DEEPRESEARCH_STUB_DELAY", "0.05")
        )


def get_settings() -> Settings:
    return Settings()
