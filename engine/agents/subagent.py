"""Subagent: Haiku relevance filter + Sonnet synthesis per sub-question.

search_node fans out over all sub-questions in parallel via asyncio.gather.
"""
from __future__ import annotations

import asyncio
import logging

import anthropic
from langsmith import traceable

from server.app.engine.events import EventType, RunEvent

from ..config import (
    DEPTH_RESULTS,
    EFFORT_THINKING,
    HAIKU_MODEL,
    SUBAGENT_MODEL,
    compute_cost,
)
from ..tools.tavily import search as tavily_search

log = logging.getLogger("deepresearch.engine.subagent")

_client: anthropic.AsyncAnthropic | None = None

_RELEVANCE_TOOLS = [
    {
        "name": "score_results",
        "description": "Score relevance of each search result to the sub-question.",
        "input_schema": {
            "type": "object",
            "properties": {
                "scores": {
                    "type": "array",
                    "items": {"type": "integer", "minimum": 1, "maximum": 5},
                    "description": "Relevance score (1=irrelevant, 5=highly relevant) for each result.",
                }
            },
            "required": ["scores"],
        },
    }
]


def _get_client() -> anthropic.AsyncAnthropic:
    global _client
    if _client is None:
        _client = anthropic.AsyncAnthropic()
    return _client


@traceable(name="haiku_relevance_filter")
async def _filter_by_relevance(
    topic: str,
    results: list[dict],
    track_usage,
    min_score: int = 3,
) -> list[dict]:
    """Use Haiku to score and filter low-relevance Tavily results."""
    if not results:
        return []

    items = "\n".join(
        f"[{i + 1}] Title: {r.get('title', '')}\nSnippet: {r.get('content', '')[:300]}"
        for i, r in enumerate(results)
    )
    prompt = (
        f"Rate the relevance of each search result to the research sub-question below.\n"
        f"Score 1-5 (1=irrelevant, 5=highly relevant).\n\n"
        f"Sub-question: {topic}\n\nSearch results:\n{items}\n\n"
        f"Use score_results to output one score per result."
    )

    try:
        resp = await _get_client().messages.create(
            model=HAIKU_MODEL,
            max_tokens=512,
            tools=_RELEVANCE_TOOLS,
            tool_choice={"type": "any"},
            messages=[{"role": "user", "content": prompt}],
        )
        await track_usage(HAIKU_MODEL, resp.usage.input_tokens, resp.usage.output_tokens)
        tool_block = next(b for b in resp.content if b.type == "tool_use")
        scores: list[int] = tool_block.input["scores"]
        return [r for r, s in zip(results, scores) if s >= min_score]
    except Exception:
        log.warning("haiku_relevance_filter_failed; keeping all results", exc_info=True)
        return results


@traceable(name="subagent_synthesize")
async def _synthesize_findings(
    topic: str,
    results: list[dict],
    track_usage,
    effort: str,
) -> str:
    """Use Sonnet to synthesize Tavily results into a focused summary."""
    thinking = EFFORT_THINKING.get(effort)

    items = "\n\n".join(
        f"[{i + 1}] {r.get('title', '')}\nURL: {r.get('url', '')}\n{r.get('content', '')}"
        for i, r in enumerate(results)
    )
    prompt = (
        f"You are a research subagent. Synthesize the following search results into a "
        f"focused, factual summary that directly answers the sub-question.\n\n"
        f"Sub-question: {topic}\n\nSearch results:\n{items}\n\n"
        f"Write 2-4 paragraphs. Be specific: include key facts, statistics, and findings. "
        f"Reference sources by index number, e.g. [1], [2]."
    )

    kwargs: dict = {
        "model": SUBAGENT_MODEL,
        "max_tokens": 4096,
        "messages": [{"role": "user", "content": prompt}],
    }
    if thinking:
        kwargs["thinking"] = thinking

    resp = await _get_client().messages.create(**kwargs)
    await track_usage(SUBAGENT_MODEL, resp.usage.input_tokens, resp.usage.output_tokens)
    return next(b.text for b in resp.content if b.type == "text")


@traceable(name="run_subagent")
async def _run_subagent(
    subagent_id: str,
    topic: str,
    controls: dict,
    emit,
    track_usage,
) -> dict:
    """Run one subagent: search → filter → synthesize."""
    depth: str = controls.get("depth", "Standard")
    effort: str = controls.get("effort", "high")
    max_results: int = DEPTH_RESULTS.get(depth, 5)

    raw_results = await tavily_search(topic, max_results=max_results)
    filtered = await _filter_by_relevance(topic, raw_results, track_usage)

    # Fall back to unfiltered if everything was scored out.
    if not filtered:
        filtered = raw_results[:3]

    findings = await _synthesize_findings(topic, filtered, track_usage, effort)

    sources = [
        {
            "title": r.get("title", ""),
            "url": r.get("url", ""),
            "content": r.get("content", ""),
            "score": r.get("score", 0.0),
            "subagent": subagent_id,
        }
        for r in filtered
    ]

    return {"id": subagent_id, "topic": topic, "findings": findings, "sources": sources}


@traceable(name="search_node")
async def search_node(state: dict) -> dict:
    emit = state["emit"]
    track_usage = state["track_usage"]
    topics: list[str] = state["sub_questions"]
    controls: dict = state["controls"]

    await emit(RunEvent(EventType.STAGE, {"stage": "search", "status": "active"}))
    for i, topic in enumerate(topics):
        await emit(RunEvent(EventType.SUBAGENT, {"id": f"sa-{i + 1}", "topic": topic, "status": "running"}))

    tasks = [
        _run_subagent(f"sa-{i + 1}", topic, controls, emit, track_usage)
        for i, topic in enumerate(topics)
    ]
    raw_results = await asyncio.gather(*tasks, return_exceptions=True)

    subagent_results: list[dict] = []
    for i, (topic, result) in enumerate(zip(topics, raw_results)):
        sid = f"sa-{i + 1}"
        if isinstance(result, Exception):
            log.error("subagent_failed", extra={"subagent_id": sid, "error": str(result)})
            await emit(RunEvent(EventType.SUBAGENT, {"id": sid, "topic": topic, "status": "error"}))
        else:
            subagent_results.append(result)
            await emit(RunEvent(EventType.SUBAGENT, {"id": sid, "topic": topic, "status": "ok"}))

    # Aggregate sources with global indices.
    all_sources: list[dict] = []
    idx = 1
    for sr in subagent_results:
        for src in sr["sources"]:
            all_sources.append({**src, "idx": idx})
            idx += 1

    await emit(RunEvent(EventType.STAGE, {"stage": "search", "status": "done"}))

    return {"subagent_results": subagent_results, "all_sources": all_sources}
