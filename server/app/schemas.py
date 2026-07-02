"""Pydantic request/response models — the wire contract with the client."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

Depth = Literal["Standard", "Deep"]
Effort = Literal["low", "medium", "high"]
RunStatus = Literal["running", "done", "error"]


class RunControls(BaseModel):
    depth: Depth = "Standard"
    effort: Effort = "high"
    max_subagents: int = Field(default=5, ge=1, le=8)
    recency_months: int = Field(default=18, ge=1, le=36)


class RunCreate(BaseModel):
    query: str = Field(min_length=1, max_length=2000)
    controls: RunControls = Field(default_factory=RunControls)


class RunCreated(BaseModel):
    id: str
    status: RunStatus


class Metrics(BaseModel):
    tokens: int = 0
    cost: float = 0.0
    elapsed: float = 0.0
    quality: float | None = None


class SourceSpan(BaseModel):
    idx: int
    claim: str
    title: str
    url: str
    quote: str
    subagent: str


class RunDetail(BaseModel):
    id: str
    query: str
    status: RunStatus
    controls: RunControls
    markdown: str | None = None
    metrics: Metrics = Field(default_factory=Metrics)
    error: str | None = None
    created_at: str


class RunSummary(BaseModel):
    id: str
    query: str
    status: RunStatus
    metrics: Metrics = Field(default_factory=Metrics)
    created_at: str


class SourcesResponse(BaseModel):
    run_id: str
    sources: list[SourceSpan]
