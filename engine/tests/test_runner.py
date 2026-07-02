"""Integration test: LangGraphEngineRunner yields the correct event sequence."""
from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from server.app.engine.events import EventType

from .conftest import make_text_response, make_tool_response


def _make_anthropic_mock():
    """Return a mock anthropic client that plays through a full pipeline sequence."""
    decompose_resp = make_tool_response(
        "set_sub_questions", {"sub_questions": ["Sub-Q1", "Sub-Q2"]}
    )
    haiku_resp = make_tool_response("score_results", {"scores": [5, 4]})
    sonnet_resp = make_text_response("Research findings for the sub-question.")
    synthesize_resp = make_text_response("# Research Report\n\nSynthesized document [1][2].")
    cite_resp = make_tool_response(
        "output_citations",
        {
            "document": "# Research Report\n\nSynthesized document [1][2].",
            "sources": [
                {
                    "idx": 1,
                    "claim": "Synthesized document.",
                    "title": "Source A",
                    "url": "https://a.com",
                    "quote": "Relevant quote A",
                    "subagent": "sa-1",
                },
                {
                    "idx": 2,
                    "claim": "Synthesized document.",
                    "title": "Source B",
                    "url": "https://b.com",
                    "quote": "Relevant quote B",
                    "subagent": "sa-2",
                },
            ],
        },
    )

    mock_client = AsyncMock()
    mock_client.messages.create = AsyncMock(
        side_effect=[
            decompose_resp,
            haiku_resp, sonnet_resp,   # sa-1
            haiku_resp, sonnet_resp,   # sa-2
            synthesize_resp,
            cite_resp,
        ]
    )
    return mock_client


@pytest.mark.asyncio
async def test_runner_yields_all_stage_events():
    tavily_results = [
        {"title": "T1", "url": "https://t1.com", "content": "Content 1", "score": 0.9},
        {"title": "T2", "url": "https://t2.com", "content": "Content 2", "score": 0.8},
    ]

    with (
        patch("engine.agents.lead._get_client", return_value=_make_anthropic_mock()),
        patch("engine.agents.subagent._get_client", return_value=_make_anthropic_mock()),
        patch("engine.agents.synthesizer._get_client", return_value=_make_anthropic_mock()),
        patch("engine.agents.citation._get_client", return_value=_make_anthropic_mock()),
        patch("engine.agents.subagent.tavily_search", new=AsyncMock(return_value=tavily_results)),
    ):
        # Rebuild graph with mocked clients.
        with patch("engine.runner.build_graph") as mock_build:
            from engine.graph import build_graph
            mock_build.return_value = build_graph()

            from engine.runner import LangGraphEngineRunner

            runner = LangGraphEngineRunner()
            events = [e async for e in runner.run("run-1", "What is AI?", {"depth": "Standard", "effort": "low", "max_subagents": 2})]

    types = [e.type for e in events]
    assert EventType.STAGE in types
    assert EventType.SUBAGENT in types
    assert EventType.RESULT in types


@pytest.mark.asyncio
async def test_runner_result_event_has_required_fields():
    tavily_results = [{"title": "T", "url": "https://t.com", "content": "C", "score": 0.9}]

    with (
        patch("engine.agents.lead._get_client", return_value=_make_anthropic_mock()),
        patch("engine.agents.subagent._get_client", return_value=_make_anthropic_mock()),
        patch("engine.agents.synthesizer._get_client", return_value=_make_anthropic_mock()),
        patch("engine.agents.citation._get_client", return_value=_make_anthropic_mock()),
        patch("engine.agents.subagent.tavily_search", new=AsyncMock(return_value=tavily_results)),
    ):
        with patch("engine.runner.build_graph") as mock_build:
            from engine.graph import build_graph
            mock_build.return_value = build_graph()

            from engine.runner import LangGraphEngineRunner

            runner = LangGraphEngineRunner()
            events = [e async for e in runner.run("run-2", "AI query", {"depth": "Standard", "effort": "low", "max_subagents": 2})]

    result_event = next(e for e in events if e.type == EventType.RESULT)
    assert "markdown" in result_event.data
    assert "sources" in result_event.data
    assert "metrics" in result_event.data
    assert isinstance(result_event.data["sources"], list)
