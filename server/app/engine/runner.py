"""The EngineRunner protocol.

Any engine (the real LangGraph graph, or the test stub) implements ``run`` as an
async generator yielding :class:`RunEvent`. It must yield exactly one
``EventType.RESULT`` event carrying the final ``{markdown, sources, metrics}``;
the orchestrator persists that and emits the terminal ``done`` to clients.
"""

from __future__ import annotations

from collections.abc import AsyncGenerator
from typing import Any, Protocol, runtime_checkable

from .events import RunEvent


@runtime_checkable
class EngineRunner(Protocol):
    async def run(
        self, run_id: str, query: str, controls: dict[str, Any]
    ) -> AsyncGenerator[RunEvent, None]: ...
