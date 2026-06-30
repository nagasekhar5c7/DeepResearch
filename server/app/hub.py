"""In-memory pub/sub for live run events.

Each run gets a :class:`RunChannel` that buffers every event. Subscribers
(SSE connections) replay buffered events then receive new ones live, so a client
that connects mid-run still sees the full pipeline. Channels are evicted when the
run completes; persisted results live in SQLite for late-connecting clients.
"""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator

from .engine.events import RunEvent


class RunChannel:
    def __init__(self) -> None:
        self._events: list[RunEvent] = []
        self._closed = False
        self._cond = asyncio.Condition()

    async def publish(self, event: RunEvent) -> None:
        async with self._cond:
            self._events.append(event)
            if event.is_terminal:
                self._closed = True
            self._cond.notify_all()

    async def subscribe(self) -> AsyncIterator[RunEvent]:
        """Yield buffered events, then live events until the run closes."""
        i = 0
        while True:
            async with self._cond:
                while i >= len(self._events) and not self._closed:
                    await self._cond.wait()
                batch = self._events[i:]
                i = len(self._events)
                closed = self._closed
            for event in batch:
                yield event
            if closed:
                return


class RunHub:
    def __init__(self) -> None:
        self._channels: dict[str, RunChannel] = {}

    def channel(self, run_id: str) -> RunChannel:
        ch = self._channels.get(run_id)
        if ch is None:
            ch = RunChannel()
            self._channels[run_id] = ch
        return ch

    def get(self, run_id: str) -> RunChannel | None:
        return self._channels.get(run_id)

    def remove(self, run_id: str) -> None:
        self._channels.pop(run_id, None)
