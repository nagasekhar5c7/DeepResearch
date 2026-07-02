"""Model IDs, depth/effort mappings, cost rates."""
from __future__ import annotations

LEAD_MODEL = "claude-opus-4-8"
SUBAGENT_MODEL = "claude-sonnet-4-6"
HAIKU_MODEL = "claude-haiku-4-5-20251001"

# depth → max Tavily results per subagent search
DEPTH_RESULTS: dict[str, int] = {
    "Standard": 5,
    "Deep": 10,
}

# effort → anthropic thinking param (None = no extended thinking)
EFFORT_THINKING: dict[str, dict | None] = {
    "low": None,
    "medium": {"type": "enabled", "budget_tokens": 4000},
    "high": {"type": "adaptive"},
}

# $ per 1M tokens: (input_rate, output_rate)
_COST_RATES: dict[str, tuple[float, float]] = {
    LEAD_MODEL:    (5.0,  25.0),
    SUBAGENT_MODEL:(3.0,  15.0),
    HAIKU_MODEL:   (1.0,   5.0),
}


def compute_cost(model: str, input_tokens: int, output_tokens: int) -> float:
    in_rate, out_rate = _COST_RATES.get(model, (5.0, 25.0))
    return (input_tokens * in_rate + output_tokens * out_rate) / 1_000_000
