"""Run routes — submit, stream (SSE), fetch, sources, history, export.

Paths mirror client/CLAUDE.md; do not rename without updating the client doc.
"""

from __future__ import annotations

import re
import uuid
from io import BytesIO
from typing import Any

from fastapi import APIRouter, Request
from fastapi.responses import Response, StreamingResponse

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


@router.get("/runs/{run_id}/export/docx")
async def export_docx(run_id: str, request: Request) -> Response:
    store = request.app.state.store
    row = store.get_run(run_id)
    if row is None:
        raise NotFoundError(f"run {run_id} not found")
    markdown = row.get("markdown") or ""
    sources = store.get_sources(run_id)
    buf = _build_docx(row["query"], markdown, sources)
    return Response(
        content=buf.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="research-{run_id}.docx"'},
    )


def _build_docx(query: str, markdown: str, sources: list[dict[str, Any]]) -> BytesIO:
    from docx import Document  # noqa: PLC0415

    doc = Document()
    doc.add_heading(query, 0)

    # Strip inline citation markers [N] for cleaner body text
    _cite_re = re.compile(r"\[\d+\]")

    for raw in markdown.split("\n"):
        line = raw.rstrip()
        if line.startswith("# "):
            doc.add_heading(line[2:].strip(), 1)
        elif line.startswith("## "):
            doc.add_heading(line[3:].strip(), 2)
        elif line.startswith("### "):
            doc.add_heading(line[4:].strip(), 3)
        elif line.startswith("- "):
            doc.add_paragraph(_cite_re.sub("", line[2:]).strip(), style="List Bullet")
        elif line.strip():
            doc.add_paragraph(_cite_re.sub("", line).strip())

    if sources:
        doc.add_heading("Sources", 1)
        for s in sources:
            p = doc.add_paragraph()
            run = p.add_run(f"[{s['idx']}] {s['title']}")
            run.bold = True
            p.add_run(f"\n{s['url']}")
            if s.get("quote"):
                doc.add_paragraph(f"“{s['quote']}”", style="Quote")

    buf = BytesIO()
    doc.save(buf)
    buf.seek(0)
    return buf
