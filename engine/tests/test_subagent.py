"""Unit tests for the subagent search node."""
from __future__ import annotations

from unittest.mock import AsyncMock, patch

import pytest

from server.app.engine.events import EventType

from .conftest import make_text_response, make_tool_response


@pytest.mark.asyncio
async def test_search_node_emits_stage_and_subagent_events(make_state, collected_events):
    state = make_state(sub_questions=["Q1", "Q2"])

    haiku_resp = make_tool_response("score_results", {"scores": [5, 4, 3]}, model="claude-haiku-4-5-20251001")
    sonnet_resp = make_text_response("Findings for the sub-question.", model="claude-sonnet-4-6")

    tavily_results = [
        {"title": "A", "url": "https://a.com", "content": "Content A", "score": 0.9},
        {"title": "B", "url": "https://b.com", "content": "Content B", "score": 0.8},
        {"title": "C", "url": "https://c.com", "content": "Content C", "score": 0.7},
    ]

    with (
        patch("engine.agents.subagent._get_client") as mock_client_fn,
        patch("engine.agents.subagent.tavily_search", new=AsyncMock(return_value=tavily_results)),
    ):
        mock_client = AsyncMock()
        mock_client.messages.create = AsyncMock(side_effect=[
            haiku_resp, sonnet_resp,  # sa-1
            haiku_resp, sonnet_resp,  # sa-2
        ])
        mock_client_fn.return_value = mock_client

        from engine.agents.subagent import search_node

        result = await search_node(state)

    stage_events = [e for e in collected_events if e.type == EventType.STAGE]
    assert any(e.data["stage"] == "search" and e.data["status"] == "active" for e in stage_events)
    assert any(e.data["stage"] == "search" and e.data["status"] == "done" for e in stage_events)

    subagent_events = [e for e in collected_events if e.type == EventType.SUBAGENT]
    statuses = {e.data["id"]: e.data["status"] for e in subagent_events}
    assert statuses.get("sa-1") == "ok"
    assert statuses.get("sa-2") == "ok"


@pytest.mark.asyncio
async def test_search_node_aggregates_sources_with_global_indices(make_state, collected_events):
    state = make_state(sub_questions=["Q1"])

    haiku_resp = make_tool_response("score_results", {"scores": [5, 4]})
    sonnet_resp = make_text_response("Summary.")

    tavily_results = [
        {"title": "Src1", "url": "https://1.com", "content": "C1", "score": 0.9},
        {"title": "Src2", "url": "https://2.com", "content": "C2", "score": 0.8},
    ]

    with (
        patch("engine.agents.subagent._get_client") as mock_client_fn,
        patch("engine.agents.subagent.tavily_search", new=AsyncMock(return_value=tavily_results)),
    ):
        mock_client = AsyncMock()
        mock_client.messages.create = AsyncMock(side_effect=[haiku_resp, sonnet_resp])
        mock_client_fn.return_value = mock_client

        from engine.agents.subagent import search_node

        result = await search_node(state)

    all_sources = result["all_sources"]
    assert all_sources[0]["idx"] == 1
    assert all_sources[1]["idx"] == 2
    assert all_sources[0]["subagent"] == "sa-1"


@pytest.mark.asyncio
async def test_search_node_continues_on_subagent_failure(make_state, collected_events):
    """Failed subagent emits 'error' status; other subagents' results are preserved."""
    state = make_state(sub_questions=["Q1", "Q2"])

    sonnet_resp = make_text_response("Findings.")
    haiku_resp = make_tool_response("score_results", {"scores": [5]})

    tavily_results = [{"title": "T", "url": "https://t.com", "content": "C", "score": 0.9}]

    call_count = {"n": 0}

    async def side_effect(*args, **kwargs):
        call_count["n"] += 1
        # First two calls (haiku + sonnet for sa-1) succeed; sa-2 haiku raises.
        if call_count["n"] == 1:
            return haiku_resp
        if call_count["n"] == 2:
            return sonnet_resp
        raise RuntimeError("Tavily timeout")

    async def tavily_side_effect(query, max_results=5):
        if "Q2" in query:
            raise RuntimeError("Tavily timeout")
        return tavily_results

    with (
        patch("engine.agents.subagent._get_client") as mock_client_fn,
        patch("engine.agents.subagent.tavily_search", new=AsyncMock(side_effect=tavily_side_effect)),
    ):
        mock_client = AsyncMock()
        mock_client.messages.create = AsyncMock(side_effect=side_effect)
        mock_client_fn.return_value = mock_client

        from engine.agents.subagent import search_node

        result = await search_node(state)

    # sa-1 succeeded, sa-2 failed → 1 result in subagent_results
    assert len(result["subagent_results"]) == 1

    error_events = [
        e for e in collected_events
        if e.type == EventType.SUBAGENT and e.data.get("status") == "error"
    ]
    assert len(error_events) == 1
    assert error_events[0].data["id"] == "sa-2"
