"""SQLite persistence for runs, reports, and source spans."""
from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


class Store:
    """Thin synchronous wrapper over a single SQLite file.

    Calls are short and guarded by a process lock; safe to invoke from async
    handlers for the MVP's load. Swap for an async driver if it becomes a
    bottleneck.
    """

    def __init__(self, db_path: Path | str):
        self.db_path = str(db_path)
        self._lock = threading.Lock()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        return conn

    def init_db(self) -> None:
        with self._lock, self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS runs (
                    id          TEXT PRIMARY KEY,
                    query       TEXT NOT NULL,
                    controls    TEXT NOT NULL,
                    status      TEXT NOT NULL,
                    error       TEXT,
                    tokens      INTEGER NOT NULL DEFAULT 0,
                    cost        REAL    NOT NULL DEFAULT 0,
                    quality     REAL,
                    elapsed     REAL    NOT NULL DEFAULT 0,
                    created_at  TEXT NOT NULL,
                    finished_at TEXT
                );
                CREATE TABLE IF NOT EXISTS reports (
                    run_id     TEXT PRIMARY KEY REFERENCES runs(id) ON DELETE CASCADE,
                    markdown   TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS sources (
                    run_id   TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
                    idx      INTEGER NOT NULL,
                    claim    TEXT NOT NULL,
                    title    TEXT NOT NULL,
                    url      TEXT NOT NULL,
                    quote    TEXT NOT NULL,
                    subagent TEXT NOT NULL,
                    PRIMARY KEY (run_id, idx)
                );
                """
            )

    # ---- writes -------------------------------------------------------------
    def create_run(self, run_id: str, query: str, controls: dict[str, Any]) -> None:
        with self._lock, self._connect() as conn:
            conn.execute(
                "INSERT INTO runs (id, query, controls, status, created_at) "
                "VALUES (?, ?, ?, 'running', ?)",
                (run_id, query, json.dumps(controls), _now()),
            )

    def set_status(
        self,
        run_id: str,
        status: str,
        *,
        error: Optional[str] = None,
        metrics: Optional[dict[str, Any]] = None,
    ) -> None:
        m = metrics or {}
        with self._lock, self._connect() as conn:
            conn.execute(
                "UPDATE runs SET status = ?, error = ?, tokens = ?, cost = ?, "
                "quality = ?, elapsed = ?, finished_at = ? WHERE id = ?",
                (
                    status,
                    error,
                    int(m.get("tokens", 0)),
                    float(m.get("cost", 0.0)),
                    m.get("quality"),
                    float(m.get("elapsed", 0.0)),
                    _now() if status in ("done", "error") else None,
                    run_id,
                ),
            )

    def save_report(self, run_id: str, markdown: str) -> None:
        with self._lock, self._connect() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO reports (run_id, markdown, created_at) "
                "VALUES (?, ?, ?)",
                (run_id, markdown, _now()),
            )

    def save_sources(self, run_id: str, sources: list[dict[str, Any]]) -> None:
        with self._lock, self._connect() as conn:
            conn.execute("DELETE FROM sources WHERE run_id = ?", (run_id,))
            conn.executemany(
                "INSERT INTO sources (run_id, idx, claim, title, url, quote, subagent) "
                "VALUES (?, ?, ?, ?, ?, ?, ?)",
                [
                    (
                        run_id,
                        s["idx"],
                        s["claim"],
                        s["title"],
                        s["url"],
                        s["quote"],
                        s["subagent"],
                    )
                    for s in sources
                ],
            )

    # ---- reads --------------------------------------------------------------
    def get_run(self, run_id: str) -> Optional[dict[str, Any]]:
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT * FROM runs WHERE id = ?", (run_id,)).fetchone()
            if row is None:
                return None
            rep = conn.execute(
                "SELECT markdown FROM reports WHERE run_id = ?", (run_id,)
            ).fetchone()
        return self._run_dict(row, markdown=rep["markdown"] if rep else None)

    def list_runs(self, limit: int = 100) -> list[dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM runs ORDER BY created_at DESC LIMIT ?", (limit,)
            ).fetchall()
        return [self._run_dict(r) for r in rows]

    def get_sources(self, run_id: str) -> list[dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT idx, claim, title, url, quote, subagent FROM sources "
                "WHERE run_id = ? ORDER BY idx",
                (run_id,),
            ).fetchall()
        return [dict(r) for r in rows]

    def run_exists(self, run_id: str) -> bool:
        with self._lock, self._connect() as conn:
            return (
                conn.execute("SELECT 1 FROM runs WHERE id = ?", (run_id,)).fetchone()
                is not None
            )

    @staticmethod
    def _run_dict(row: sqlite3.Row, *, markdown: Optional[str] = None) -> dict[str, Any]:
        return {
            "id": row["id"],
            "query": row["query"],
            "controls": json.loads(row["controls"]),
            "status": row["status"],
            "error": row["error"],
            "markdown": markdown,
            "metrics": {
                "tokens": row["tokens"],
                "cost": row["cost"],
                "elapsed": row["elapsed"],
                "quality": row["quality"],
            },
            "created_at": row["created_at"],
        }
