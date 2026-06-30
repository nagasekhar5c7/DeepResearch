"""Event types streamed from the engine and serialized as SSE frames."""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from typing import Any


class EventType:
    STAGE = "stage"        # pipeline stage transition: {stage, status}
    SUBAGENT = "subagent"  # subagent status: {id, topic, status}
    LOG = "log"            # lead orchestrator log line: {line}
    METRIC = "metric"      # running metrics: {tokens, cost, elapsed}
    RESULT = "result"      # internal: final {markdown, sources, metrics}
    DONE = "done"          # terminal success: {run_id}
    ERROR = "error"        # terminal failure: {message}

    TERMINAL = frozenset({DONE, ERROR})


@dataclass
class RunEvent:
    type: str
    data: dict[str, Any] = field(default_factory=dict)

    def sse(self) -> str:
        """Render as a Server-Sent Events frame."""
        return f"event: {self.type}\ndata: {json.dumps(self.data)}\n\n"

    @property
    def is_terminal(self) -> bool:
        return self.type in EventType.TERMINAL
