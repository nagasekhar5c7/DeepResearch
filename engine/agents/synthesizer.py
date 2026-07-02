"""Synthesizer: composes the final research document from all subagent findings (Opus)."""
from __future__ import annotations

import anthropic
from langsmith import traceable

from server.app.engine.events import EventType, RunEvent

from ..config import EFFORT_THINKING, LEAD_MODEL, compute_cost

_client: anthropic.AsyncAnthropic | None = None


def _get_client() -> anthropic.AsyncAnthropic:
    global _client
    if _client is None:
        _client = anthropic.AsyncAnthropic()
    return _client


def _format_findings(subagent_results: list[dict]) -> str:
    parts = []
    for sr in subagent_results:
        parts.append(f"### Sub-question: {sr['topic']}\n{sr['findings']}")
    return "\n\n".join(parts)


def _format_sources(all_sources: list[dict]) -> str:
    lines = []
    for src in all_sources:
        lines.append(
            f"[{src['idx']}] {src['title']} — {src['url']}\n"
            f"    {src['content'][:300]}"
        )
    return "\n".join(lines)


@traceable(name="synthesize_node")
async def synthesize_node(state: dict) -> dict:
    emit = state["emit"]
    track_usage = state["track_usage"]
    query: str = state["query"]
    controls: dict = state["controls"]
    effort: str = controls.get("effort", "high")
    thinking = EFFORT_THINKING.get(effort)
    subagent_results: list[dict] = state["subagent_results"]
    all_sources: list[dict] = state["all_sources"]

    await emit(RunEvent(EventType.STAGE, {"stage": "synthesize", "status": "active"}))
    await emit(RunEvent(EventType.LOG, {"line": "Synthesizing findings into research document…"}))

    findings_text = _format_findings(subagent_results)
    sources_text = _format_sources(all_sources)

    prompt = (
        f"You are a research synthesizer. Write a comprehensive, well-structured research "
        f"document that answers the original query by integrating all findings.\n\n"
        f"Original query: {query}\n\n"
        f"Research findings:\n{findings_text}\n\n"
        f"Available sources (use inline citations [N] throughout):\n{sources_text}\n\n"
        f"Write in Markdown:\n"
        f"- A descriptive # Title\n"
        f"- ## Sections covering different aspects\n"
        f"- Inline citations [N] referencing the source list above\n"
        f"- Professional, expert-level synthesis (not a list of summaries)\n"
        f"- Minimum 600 words"
    )

    kwargs: dict = {
        "model": LEAD_MODEL,
        "max_tokens": 8192,
        "messages": [{"role": "user", "content": prompt}],
    }
    if thinking:
        kwargs["thinking"] = thinking

    resp = await _get_client().messages.create(**kwargs)
    await track_usage(LEAD_MODEL, resp.usage.input_tokens, resp.usage.output_tokens)

    document = next(b.text for b in resp.content if b.type == "text")

    await emit(RunEvent(EventType.STAGE, {"stage": "synthesize", "status": "done"}))

    return {"document": document}
