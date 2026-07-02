# engine — DeepResearch AI Layer

The multi-agent research system, built on **LangGraph** with **Claude** models
and the **Tavily** search tool. Implements the orchestrator-worker pattern from
Anthropic's [multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system).

## Agent roles & models
| Role | Model | Used in |
|---|---|---|
| Lead orchestrator · synthesizer · citation | `claude-opus-4-8` | lead.py, synthesizer.py, citation.py |
| Parallel research subagents | `claude-sonnet-4-6` | subagent.py |
| Relevance filtering / classification | `claude-haiku-4-5-20251001` | subagent.py |

All agents use the official `anthropic` Python SDK with forced tool use for
structured output and adaptive thinking (`thinking={"type": "adaptive"}`) when
`effort="high"` (the default).

## Pipeline flow

```
decompose_node  →  search_node  →  synthesize_node  →  cite_node
   (Opus)           (parallel)        (Opus)             (Opus)
                 Haiku filter each
                 Sonnet synthesize
```

1. **decompose** (Opus): query → N sub-questions via tool use
2. **search** (parallel `asyncio.gather`):
   - Tavily: fetch `max_results` results (5 for Standard depth, 10 for Deep)
   - Haiku: score relevance 1-5, discard < 3
   - Sonnet: synthesize filtered results into findings + source list
3. **synthesize** (Opus): all findings → Markdown document with `[N]` citations
4. **cite** (Opus): verify citations, extract SourceSpan list, emit `RESULT` event

## Run controls

| Control | Values | Engine behaviour |
|---|---|---|
| `depth` | `Standard` / `Deep` | 5 / 10 Tavily results per subagent |
| `effort` | `low` / `medium` / `high` | no thinking / 4k budget / adaptive |
| `max_subagents` | 1–8 | number of parallel search subagents |

## Project structure

```
engine/
├── __init__.py          # exports LangGraphEngineRunner
├── config.py            # model IDs, depth/effort mappings, cost rates
├── state.py             # ResearchState TypedDict
├── graph.py             # build_graph() → compiled StateGraph
├── runner.py            # LangGraphEngineRunner (EngineRunner protocol)
├── agents/
│   ├── lead.py          # decompose_node
│   ├── subagent.py      # search_node + run_subagent + haiku relevance filter
│   ├── synthesizer.py   # synthesize_node
│   └── citation.py      # cite_node
├── tools/
│   └── tavily.py        # async Tavily search wrapper
└── tests/               # pytest unit + integration tests
```

## Local setup

```bash
# Run from the repo root (DeepResearch/) so `server` and `engine` are importable.
python -m venv .venv && source .venv/bin/activate
pip install -r engine/requirements.txt

export ANTHROPIC_API_KEY=...
export TAVILY_API_KEY=...
export LANGSMITH_API_KEY=...    # optional; enables LangSmith tracing

cd engine && pytest
```

## LangSmith tracing

Set `LANGSMITH_API_KEY` before starting the server. The runner auto-sets
`LANGCHAIN_TRACING_V2=true` and `LANGCHAIN_API_KEY`, which enables LangGraph's
built-in tracing. Agent functions are also decorated with `@traceable`.

## EngineRunner protocol

`LangGraphEngineRunner` implements the protocol in
[`server/app/engine/runner.py`](../server/app/engine/runner.py):

```python
async def run(run_id, query, controls) -> AsyncIterator[RunEvent]
```

The server auto-selects the real engine when `ANTHROPIC_API_KEY` and
`TAVILY_API_KEY` are set; otherwise falls back to the stub.

## Evaluation (LangSmith)

- **Offline:** 50 curated golden-set queries — TODO: scaffold eval harness
- **Online:** LLM-as-judge scoring of live runs — TODO

See the [global CLAUDE.md](../CLAUDE.md) for the overall architecture.
