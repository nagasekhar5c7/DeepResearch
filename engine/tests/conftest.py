"""Shared test fixtures for the engine test suite."""
from __future__ import annotations

import asyncio
from typing import Any
from unittest.mock import AsyncMock, MagicMock

import pytest

from server.app.engine.events import RunEvent


def make_tool_response(tool_name: str, tool_input: dict, model: str = "claude-opus-4-8") -> MagicMock:
    """Build a mock anthropic Messages response that contains a single tool_use block."""
    block = MagicMock()
    block.type = "tool_use"
    block.name = tool_name
    block.input = tool_input

    resp = MagicMock()
    resp.content = [block]
    resp.usage = MagicMock(input_tokens=100, output_tokens=50)
    return resp


def make_text_response(text: str, model: str = "claude-sonnet-4-6") -> MagicMock:
    """Build a mock anthropic Messages response that contains a single text block."""
    block = MagicMock()
    block.type = "text"
    block.text = text

    resp = MagicMock()
    resp.content = [block]
    resp.usage = MagicMock(input_tokens=200, output_tokens=300)
    return resp


@pytest.fixture
def collected_events() -> list[RunEvent]:
    return []


@pytest.fixture
def make_state(collected_events):
    """Factory that builds a minimal ResearchState dict for unit tests."""
    metrics: dict[str, Any] = {"tokens": 0, "cost": 0.0}

    async def emit(event: RunEvent) -> None:
        collected_events.append(event)

    async def track_usage(model: str, input_tokens: int, output_tokens: int) -> None:
        metrics["tokens"] += input_tokens + output_tokens

    def _make(
        query: str = "Test query",
        controls: dict | None = None,
        **extra,
    ) -> dict:
        base: dict[str, Any] = {
            "run_id": "test-run-1",
            "query": query,
            "controls": controls or {"depth": "Standard", "effort": "high", "max_subagents": 3},
            "emit": emit,
            "track_usage": track_usage,
            "metrics": metrics,
            "sub_questions": [],
            "subagent_results": [],
            "all_sources": [],
            "document": "",
            "sources": [],
        }
        base.update(extra)
        return base

    return _make
