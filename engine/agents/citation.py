"""Citation agent: attaches structured SourceSpan citations to the document (Opus + tool use)."""
from __future__ import annotations

import anthropic
from langsmith import traceable

from server.app.engine.events import EventType, RunEvent

from ..config import EFFORT_THINKING, LEAD_MODEL, compute_cost

_client: anthropic.AsyncAnthropic | None = None

_CITATION_TOOLS = [
    {
        "name": "output_citations",
        "description": (
            "Output the final research document with clean [N] inline citations "
            "and a structured source list."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "document": {
                    "type": "string",
                    "description": "The Markdown document with verified [N] inline citations.",
                },
                "sources": {
                    "type": "array",
                    "description": "One entry per cited source.",
                    "items": {
                        "type": "object",
                        "properties": {
                            "idx": {"type": "integer", "description": "Citation number [N]."},
                            "claim": {
                                "type": "string",
                                "description": "The sentence in the document where [N] appears.",
                            },
                            "title": {"type": "string", "description": "Source page title."},
                            "url": {"type": "string", "description": "Source URL."},
                            "quote": {
                                "type": "string",
                                "description": "Short supporting quote from the source (≤200 chars).",
                            },
                            "subagent": {
                                "type": "string",
                                "description": "ID of the subagent that found this source.",
                            },
                        },
                        "required": ["idx", "claim", "title", "url", "quote", "subagent"],
                    },
                },
            },
            "required": ["document", "sources"],
        },
    }
]


def _get_client() -> anthropic.AsyncAnthropic:
    global _client
    if _client is None:
        _client = anthropic.AsyncAnthropic()
    return _client


def _format_sources_for_prompt(all_sources: list[dict]) -> str:
    lines = []
    for src in all_sources:
        lines.append(
            f"[{src['idx']}] subagent={src['subagent']}\n"
            f"    Title: {src['title']}\n"
            f"    URL:   {src['url']}\n"
            f"    Content: {src['content'][:400]}"
        )
    return "\n\n".join(lines)


@traceable(name="cite_node")
async def cite_node(state: dict) -> dict:
    emit = state["emit"]
    track_usage = state["track_usage"]
    metrics: dict = state["metrics"]
    controls: dict = state["controls"]
    effort: str = controls.get("effort", "high")
    thinking = EFFORT_THINKING.get(effort)
    document: str = state["document"]
    all_sources: list[dict] = state["all_sources"]

    await emit(RunEvent(EventType.STAGE, {"stage": "cite", "status": "active"}))
    await emit(RunEvent(EventType.LOG, {"line": "Attaching traceable citations…"}))

    sources_text = _format_sources_for_prompt(all_sources)

    prompt = (
        f"You are a citation specialist. Review this research document and its sources.\n\n"
        f"Tasks:\n"
        f"1. Verify all inline [N] citations are correct and well-formed.\n"
        f"2. For each cited source, extract the exact sentence where [N] appears (the claim) "
        f"and a short supporting quote from the source content (≤200 chars).\n"
        f"3. Only include sources that are actually cited in the document.\n\n"
        f"Research document:\n{document}\n\n"
        f"Available sources:\n{sources_text}\n\n"
        f"Use output_citations to return the final document and structured source list."
    )

    kwargs: dict = {
        "model": LEAD_MODEL,
        "max_tokens": 16384,
        "tools": _CITATION_TOOLS,
        "tool_choice": {"type": "any"},
        "messages": [{"role": "user", "content": prompt}],
    }
    if thinking:
        kwargs["thinking"] = thinking

    resp = await _get_client().messages.create(**kwargs)
    await track_usage(LEAD_MODEL, resp.usage.input_tokens, resp.usage.output_tokens)

    tool_block = next(b for b in resp.content if b.type == "tool_use")
    final_document: str = tool_block.input["document"]
    sources: list[dict] = tool_block.input["sources"]

    await emit(RunEvent(EventType.STAGE, {"stage": "cite", "status": "done"}))

    final_metrics = {
        "tokens": metrics.get("tokens", 0),
        "cost": round(metrics.get("cost", 0.0), 6),
        "elapsed": 0.0,  # orchestrator fills in wall-clock elapsed
    }
    await emit(RunEvent(EventType.RESULT, {
        "markdown": final_document,
        "sources": sources,
        "metrics": final_metrics,
    }))

    return {"document": final_document, "sources": sources}
