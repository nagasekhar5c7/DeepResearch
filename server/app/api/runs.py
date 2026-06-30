"""Run routes — submit, stream (SSE), fetch, sources, history.

Paths mirror client/CLAUDE.md; do not rename without updating the client doc.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse

from ..engine.events import EventType, RunEvent
from ..errors import NotFoundError
from ..orchestrator import start_run
from ..schemas import (
    RunCreate,
    RunCreated,
    RunDetail,
    RunSummary,
    SourcesResponse,
)

router = APIRouter()


def _new_run_id() -> str:
    return uuid.uuid4().hex[:12]


@router.post("/runs", response_model=RunCreated, status_code=201)
async def create_run(body: RunCreate, request: Request) -> RunCreated:
    state = request.app.state
    run_id = _new_run_id()
    controls = body.controls.model_dump()
    state.store.create_run(run_id, body.query, controls)
    state.hub.channel(run_id)
    start_run(state, run_id=run_id, query=body.query, controls=controls)
    return RunCreated(id=run_id, status="running")


@router.get("/runs", response_model=list[RunSummary])
async def list_runs(request: Request) -> list[RunSummary]:
    rows = request.app.state.store.list_runs()
    return [RunSummary(**r) for r in rows]


@router.get("/runs/{run_id}", response_model=RunDetail)
async def get_run(run_id: str, request: Request) -> RunDetail:
    row = request.app.state.store.get_run(run_id)
    if row is None:
        raise NotFoundError(f"run {run_id} not found")
    return RunDetail(**row)


@router.get("/runs/{run_id}/sources", response_model=SourcesResponse)
async def get_sources(run_id: str, request: Request) -> SourcesResponse:
    store = request.app.state.store
    if not store.run_exists(run_id):
        raise NotFoundError(f"run {run_id} not found")
    return SourcesResponse(run_id=run_id, sources=store.get_sources(run_id))


@router.get("/runs/{run_id}/stream")
async def stream_run(run_id: str, request: Request) -> StreamingResponse:
    state = request.app.state
    if not state.store.run_exists(run_id):
        raise NotFoundError(f"run {run_id} not found")
    channel = state.hub.get(run_id)

    async def event_source():
        if channel is None:
            row = state.store.get_run(run_id)
            if row and row["status"] == "error":
                yield RunEvent(
                    EventType.ERROR, {"message": row.get("error") or ""}
                ).sse()
            else:
                yield RunEvent(EventType.DONE, {"run_id": run_id}).sse()
            return
        async for event in channel.subscribe():
            if await request.is_disconnected():
                break
            yield event.sse()

    return StreamingResponse(
        event_source(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
