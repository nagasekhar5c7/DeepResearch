"""In-process stub engine.

Emits the same event sequence the real LangGraph engine will (decompose →
parallel subagent search → synthesize → cite → result) using placeholder data,
so the server is fully runnable and testable without API keys. Swap for the real
engine by providing another ``EngineRunner`` to the app.
"""

from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator
from typing import Any

from .events import EventType, RunEvent

_STAGES = ["decompose", "search", "synthesize", "cite"]


class StubEngineRunner:
    def __init__(self, step_delay: float = 0.0):
        self.step_delay = step_delay

    async def _tick(self) -> None:
        if self.step_delay:
            await asyncio.sleep(self.step_delay)

    async def run(
        self, run_id: str, query: str, controls: dict[str, Any]
    ) -> AsyncGenerator[RunEvent, None]:
        n = int(controls.get("max_subagents", 3))
        n = max(1, min(n, 5))
        tokens = 0
        cost = 0.0

        yield RunEvent(
            EventType.LOG, {"line": f"Lead orchestrator received query: {query!r}"}
        )
        await self._tick()

        # 1. decompose
        yield RunEvent(EventType.STAGE, {"stage": "decompose", "status": "active"})
        await self._tick()
        topics = [f"Sub-question {i + 1}" for i in range(n)]
        yield RunEvent(EventType.LOG, {"line": f"Decomposed into {n} sub-questions"})
        yield RunEvent(EventType.STAGE, {"stage": "decompose", "status": "done"})

        # 2. parallel search
        yield RunEvent(EventType.STAGE, {"stage": "search", "status": "active"})
        for i, topic in enumerate(topics):
            yield RunEvent(
                EventType.SUBAGENT,
                {"id": f"sa-{i + 1}", "topic": topic, "status": "running"},
            )
        for i, topic in enumerate(topics):
            await self._tick()
            tokens += 1800
            cost += 0.012
            yield RunEvent(
                EventType.SUBAGENT,
                {"id": f"sa-{i + 1}", "topic": topic, "status": "ok"},
            )
            yield RunEvent(
                EventType.METRIC,
                {"tokens": tokens, "cost": round(cost, 4), "elapsed": 0.0},
            )
        yield RunEvent(EventType.STAGE, {"stage": "search", "status": "done"})

        # 3. synthesize
        yield RunEvent(EventType.STAGE, {"stage": "synthesize", "status": "active"})
        await self._tick()
        tokens += 4200
        cost += 0.09
        yield RunEvent(EventType.STAGE, {"stage": "synthesize", "status": "done"})

        # 4. cite
        yield RunEvent(EventType.STAGE, {"stage": "cite", "status": "active"})
        await self._tick()
        sources = self._build_sources(topics)
        markdown = self._build_markdown(query, topics, sources)
        yield RunEvent(EventType.STAGE, {"stage": "cite", "status": "done"})

        metrics = {
            "tokens": tokens,
            "cost": round(cost, 4),
            "elapsed": 0.0,
            "quality": 0.86,
        }
        yield RunEvent(
            EventType.RESULT,
            {"markdown": markdown, "sources": sources, "metrics": metrics},
        )

    @staticmethod
    def _build_sources(topics: list[str]) -> list[dict[str, Any]]:
        sources = []
        for i, topic in enumerate(topics):
            sources.append(
                {
                    "idx": i + 1,
                    "claim": f"Key finding for {topic.lower()}.",
                    "title": f"Reference {i + 1}",
                    "url": f"https://example.com/source-{i + 1}",
                    "quote": f"Illustrative supporting quote for {topic.lower()}.",
                    "subagent": f"sa-{i + 1}",
                }
            )
        return sources

    @staticmethod
    def _build_markdown(
        query: str, topics: list[str], sources: list[dict[str, Any]]
    ) -> str:
        lines = [f"# {query}", "", "## Summary", ""]
        for s in sources:
            lines.append(f"- {s['claim']} [{s['idx']}]")
        lines += ["", "## Sources", ""]
        for s in sources:
            lines.append(f"[{s['idx']}] {s['title']} — {s['url']}")
        return "\n".join(lines)
