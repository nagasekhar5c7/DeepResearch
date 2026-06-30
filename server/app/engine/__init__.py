"""Engine integration layer.

The server runs the research engine *in-process*: it consumes an async stream of
:class:`RunEvent` from an :class:`EngineRunner` and re-emits them to clients as
SSE. The real LangGraph engine and the test stub both implement the same
``EngineRunner`` protocol, so the server never imports Claude/Tavily directly.
"""

from .events import EventType, RunEvent
from .runner import EngineRunner

__all__ = ["EventType", "RunEvent", "EngineRunner"]
