# engine — DeepResearch AI Layer

The multi-agent research system, built on **LangGraph** with **Claude** models
and the **Tavily** search tool. Implements the orchestrator-worker pattern from
Anthropic's [multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system).

## Agent roles & models
| Role | Model |
|---|---|
| Lead orchestrator · synthesizer · citation | `claude-opus-4-8` |
| Parallel research subagents | `claude-sonnet-4-6` |
| Light classification / routing | `claude-haiku-4-5` |

Use the official `anthropic` Python SDK. Default to adaptive thinking
(`thinking={"type": "adaptive"}`) and stream long generations.

## Flow
lead decomposes the query → parallel subagents search (Tavily) →
synthesizer composes the document → citation agent attaches sources.

## Evaluation (LangSmith)
- **Offline:** 50 curated golden-set queries with reference answers.
- **Online:** LLM-as-judge scoring of live runs.

## Integration contract with the server

The server expects the engine to satisfy the `EngineRunner` protocol defined in
`server/app/engine/runner.py`:

```python
async def run(run_id, query, controls) -> AsyncGenerator[RunEvent, None]: ...
```

- Yield `RunEvent` instances (types: `stage`, `subagent`, `log`, `metric`, `result`).
- Yield **exactly one** `EventType.RESULT` event last, carrying
  `{ markdown, sources, metrics }`. The server persists this and closes the stream.
- `sources` entries must each have: `idx`, `claim`, `title`, `url`, `quote`, `subagent`.
- `controls` keys: `depth` (`"Standard"` / `"Deep"`), `effort` (`"low"` / `"medium"` / `"high"`), `max_subagents` (int 1–8).

A `StubEngineRunner` in `server/app/engine/stub.py` provides a full fake
implementation (no API keys) for local development and tests.

## Local setup (TODO: finalize once scaffolded)
```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
pytest
```

Requires `ANTHROPIC_API_KEY`, `TAVILY_API_KEY`, `LANGSMITH_API_KEY`.
See the [global CLAUDE.md](../CLAUDE.md) for the overall architecture.
