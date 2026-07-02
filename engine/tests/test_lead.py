"""Unit tests for the lead decompose agent."""
from __future__ import annotations

from unittest.mock import AsyncMock, patch

import pytest

from server.app.engine.events import EventType

from .conftest import make_tool_response


@pytest.mark.asyncio
async def test_decompose_emits_stage_events(make_state, collected_events):
    state = make_state(query="What is quantum computing?")

    mock_resp = make_tool_response(
        "set_sub_questions",
        {"sub_questions": ["Q1", "Q2", "Q3"]},
    )

    with patch("engine.agents.lead._get_client") as mock_client_fn:
        mock_client = AsyncMock()
        mock_client.messages.create = AsyncMock(return_value=mock_resp)
        mock_client_fn.return_value = mock_client

        from engine.agents.lead import decompose_node

        result = await decompose_node(state)

    stage_events = [e for e in collected_events if e.type == EventType.STAGE]
    assert any(e.data == {"stage": "decompose", "status": "active"} for e in stage_events)
    assert any(e.data == {"stage": "decompose", "status": "done"} for e in stage_events)


@pytest.mark.asyncio
async def test_decompose_returns_sub_questions(make_state, collected_events):
    state = make_state(
        query="Impact of AI on healthcare",
        controls={"depth": "Standard", "effort": "low", "max_subagents": 2},
    )

    mock_resp = make_tool_response(
        "set_sub_questions",
        {"sub_questions": ["Sub-Q1", "Sub-Q2", "Sub-Q3"]},  # 3 returned, capped at max_subagents=2
    )

    with patch("engine.agents.lead._get_client") as mock_client_fn:
        mock_client = AsyncMock()
        mock_client.messages.create = AsyncMock(return_value=mock_resp)
        mock_client_fn.return_value = mock_client

        from engine.agents.lead import decompose_node

        result = await decompose_node(state)

    assert result["sub_questions"] == ["Sub-Q1", "Sub-Q2"]


@pytest.mark.asyncio
async def test_decompose_emits_log_event(make_state, collected_events):
    state = make_state()
    mock_resp = make_tool_response("set_sub_questions", {"sub_questions": ["Q1"]})

    with patch("engine.agents.lead._get_client") as mock_client_fn:
        mock_client = AsyncMock()
        mock_client.messages.create = AsyncMock(return_value=mock_resp)
        mock_client_fn.return_value = mock_client

        from engine.agents.lead import decompose_node

        await decompose_node(state)

    log_events = [e for e in collected_events if e.type == EventType.LOG]
    assert len(log_events) >= 2  # received query + decomposed into N
