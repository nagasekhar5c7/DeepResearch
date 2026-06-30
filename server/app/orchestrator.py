"""Drives an engine run: consumes engine events, fans them to the hub, persists.

This is the in-process bridge between the engine and the SSE layer. It owns the
run lifecycle: every progress event is published to the run's channel; the single
``RESULT`` event is persisted to SQLite and converted into the terminal ``done``;
any exception is persisted as ``error`` and surfaced to subscribers.
"""

from __future__ import annotations

import asyncio
import time

from .engine.events import EventType, RunEvent
from .engine.runner import EngineRunner
from .hub import RunHub
from .logging import get_logger
from .store import Store

log = get_logger("deepresearch.orchestrator")


async def execute_run(
    *,
    store: Store,
    hub: RunHub,
    runner: EngineRunner,
    run_id: str,
    query: str,
    controls: dict,
) -> None:
    channel = hub.channel(run_id)
    started = time.monotonic()
    try:
        async for event in runner.run(run_id, query, controls):
            if event.type == EventType.RESULT:
                metrics = dict(event.data.get("metrics", {}))
                metrics["elapsed"] = round(time.monotonic() - started, 3)
                store.save_report(run_id, event.data["markdown"])
                store.save_sources(run_id, event.data["sources"])
                store.set_status(run_id, "done", metrics=metrics)
                await channel.publish(RunEvent(EventType.METRIC, metrics))
                await channel.publish(RunEvent(EventType.DONE, {"run_id": run_id}))
            else:
                await channel.publish(event)
    except Exception as exc:  # noqa: BLE001 — boundary: persist + surface, never swallow
        log.exception("run_failed", extra={"ctx_run_id": run_id})
        store.set_status(run_id, "error", error=str(exc))
        await channel.publish(RunEvent(EventType.ERROR, {"message": str(exc)}))


def start_run(app_state, *, run_id: str, query: str, controls: dict) -> asyncio.Task:
    """Schedule a run as a background task and keep a reference to it."""
    task = asyncio.create_task(
        execute_run(
            store=app_state.store,
            hub=app_state.hub,
            runner=app_state.runner,
            run_id=run_id,
            query=query,
            controls=controls,
        )
    )
    hub = app_state.hub
    app_state.tasks.add(task)
    task.add_done_callback(app_state.tasks.discard)
    task.add_done_callback(lambda _: hub.remove(run_id))
    return task
