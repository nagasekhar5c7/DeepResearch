"""Lead orchestrator: decomposes query into sub-questions (Opus + tool use)."""
from __future__ import annotations

import anthropic
from langsmith import traceable

from server.app.engine.events import EventType, RunEvent

from ..config import EFFORT_THINKING, LEAD_MODEL, compute_cost

_client: anthropic.AsyncAnthropic | None = None

_DECOMPOSE_TOOLS = [
    {
        "name": "set_sub_questions",
        "description": "Output the focused sub-questions that decompose the research query.",
        "input_schema": {
            "type": "object",
            "properties": {
                "sub_questions": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "Focused, non-overlapping sub-questions.",
                }
            },
            "required": ["sub_questions"],
        },
    }
]


def _get_client() -> anthropic.AsyncAnthropic:
    global _client
    if _client is None:
        _client = anthropic.AsyncAnthropic()
    return _client


@traceable(name="decompose")
async def decompose_node(state: dict) -> dict:
    emit = state["emit"]
    track_usage = state["track_usage"]
    query: str = state["query"]
    controls: dict = state["controls"]
    effort: str = controls.get("effort", "high")
    max_n: int = int(controls.get("max_subagents", 5))
    thinking = EFFORT_THINKING.get(effort)

    await emit(RunEvent(EventType.STAGE, {"stage": "decompose", "status": "active"}))
    await emit(RunEvent(EventType.LOG, {"line": f"Lead received query: {query!r}"}))

    prompt = (
        f"You are the lead researcher of a multi-agent research system.\n"
        f"Decompose this research query into exactly {max_n} focused, non-overlapping "
        f"sub-questions that together provide comprehensive coverage when answered.\n\n"
        f"Research query: {query}\n\n"
        f"Use the set_sub_questions tool to output the sub-questions."
    )

    kwargs: dict = {
        "model": LEAD_MODEL,
        "max_tokens": 2000,
        "tools": _DECOMPOSE_TOOLS,
        "tool_choice": {"type": "any"},
        "messages": [{"role": "user", "content": prompt}],
    }
    if thinking:
        kwargs["thinking"] = thinking

    resp = await _get_client().messages.create(**kwargs)
    await track_usage(LEAD_MODEL, resp.usage.input_tokens, resp.usage.output_tokens)

    tool_block = next(b for b in resp.content if b.type == "tool_use")
    sub_questions: list[str] = tool_block.input["sub_questions"][:max_n]

    await emit(RunEvent(EventType.LOG, {"line": f"Decomposed into {len(sub_questions)} sub-questions"}))
    await emit(RunEvent(EventType.STAGE, {"stage": "decompose", "status": "done"}))

    return {"sub_questions": sub_questions}
