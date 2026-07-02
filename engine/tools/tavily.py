"""Async Tavily search wrapper."""
from __future__ import annotations

import os

from tavily import AsyncTavilyClient

_client: AsyncTavilyClient | None = None


def _get_client() -> AsyncTavilyClient:
    global _client
    if _client is None:
        _client = AsyncTavilyClient(api_key=os.environ["TAVILY_API_KEY"])
    return _client


async def search(query: str, max_results: int = 5) -> list[dict]:
    """Return a list of Tavily result dicts: {title, url, content, score}."""
    client = _get_client()
    resp = await client.search(query, max_results=max_results)
    return resp.get("results", [])
