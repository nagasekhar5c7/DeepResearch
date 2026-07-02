"""LangGraphEngineRunner — implements the EngineRunner protocol.

Wires the LangGraph pipeline to the server's event stream via an asyncio.Queue.
Each graph node calls emit/track_usage (injected into state) to yield RunEvents
back to the server orchestrator.
"""
from __future__ import annotations

import asyncio
import logging
import os
from typing import Any, AsyncIterator

from server.app.engine.events import EventType, RunEvent
from server.app.engine.runner import EngineRunner

from .config import compute_cost
from .graph import build_graph

log = logging.getLogger("deepresearch.engine.runner")

_SENTINEL = object()


class LangGraphEngineRunner:
    """Production engine runner backed by LangGraph + Claude + Tavily."""

    def __init__(self) -> None:
        self._graph = None

    def _get_graph(self):
        if self._graph is None:
            self._graph = build_graph()
        return self._graph

    async def run(
        self, run_id: str, query: str, controls: dict[str, Any]
    ) -> AsyncIterator[RunEvent]:
        queue: asyncio.Queue = asyncio.Queue()
        metrics: dict[str, Any] = {"tokens": 0, "cost": 0.0}

        async def emit(event: RunEvent) -> None:
            await queue.put(event)

        async def track_usage(model: str, input_tokens: int, output_tokens: int) -> None:
            cost = compute_cost(model, input_tokens, output_tokens)
            metrics["tokens"] += input_tokens + output_tokens
            metrics["cost"] = round(metrics["cost"] + cost, 6)
            await emit(RunEvent(EventType.METRIC, {
                "tokens": metrics["tokens"],
                "cost": metrics["cost"],
                "elapsed": 0.0,
            }))

        initial_state: dict[str, Any] = {
            "run_id": run_id,
            "query": query,
            "controls": controls,
            "emit": emit,
            "track_usage": track_usage,
            "metrics": metrics,
            "sub_questions": [],
            "subagent_results": [],
            "all_sources": [],
            "document": "",
            "sources": [],
        }

        graph = self._get_graph()

        async def _run_graph() -> None:
            try:
                await graph.ainvoke(initial_state)
            except Exception as exc:
                await queue.put(exc)
            finally:
                await queue.put(_SENTINEL)

        asyncio.create_task(_run_graph())

        while True:
            item = await queue.get()
            if item is _SENTINEL:
                break
            if isinstance(item, Exception):
                raise item
            yield item


def _langsmith_configured() -> bool:
    return bool(os.getenv("LANGSMITH_API_KEY"))


def _configure_langsmith() -> None:
    """Point LangGraph tracing at LangSmith when the API key is available."""
    if _langsmith_configured():
        os.environ.setdefault("LANGCHAIN_TRACING_V2", "true")
        os.environ.setdefault("LANGCHAIN_API_KEY", os.environ["LANGSMITH_API_KEY"])
        log.info("langsmith_tracing_enabled")


_configure_langsmith()
