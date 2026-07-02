"""LangGraph state for the research pipeline."""
from __future__ import annotations

from typing import Any, TypedDict


class SubagentResult(TypedDict):
    id: str
    topic: str
    findings: str
    sources: list[dict[str, Any]]  # [{title, url, content, score, subagent}]


class ResearchState(TypedDict):
    run_id: str
    query: str
    controls: dict[str, Any]

    # Callables injected by runner — not serialised, in-memory only.
    emit: Any         # async (RunEvent) -> None
    track_usage: Any  # async (model, input_tokens, output_tokens) -> None
    metrics: dict[str, Any]  # shared mutable tracker {tokens, cost}

    sub_questions: list[str]
    subagent_results: list[SubagentResult]
    all_sources: list[dict[str, Any]]  # aggregated, globally indexed
    document: str
    sources: list[dict[str, Any]]     # final SourceSpan dicts
