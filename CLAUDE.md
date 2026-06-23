# DeepResearch

Give DeepResearch a research **query**; a Claude-powered **multi-agent system**
(orchestrated with LangGraph) investigates it across the web and returns a
written **document with proper, traceable citations**. The design follows
Anthropic's [multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system):
a lead agent decomposes the task, spawns context-isolated subagents that search
in parallel, then results are synthesized and cited.

> This is the **global** CLAUDE.md — a project map kept deliberately concise
> because it is loaded on every call. Detail lives in each folder's local CLAUDE.md.

## Architecture

Four layers. `OPS` wraps the other three.

```
 query ──▶ client (React) ──▶ server (FastAPI) ──▶ engine (LangGraph + Claude + Tavily)
                                                         │
            cited document ◀────────────────────────────┘
                              [ OPS: Docker · GitHub Actions · Azure AKS ]
```

**Engine flow (orchestrator-worker):**
lead **decomposes** the query → parallel **subagents** search via Tavily →
**synthesizer** composes the document → **citation agent** attaches sources.

## Tech stack

| Layer | Dir | Tech |
|---|---|---|
| Frontend | [`client/`](client/) | React + Vite + TypeScript; Playwright (E2E) |
| Backend | [`server/`](server/) | Python 3.12, FastAPI |
| AI | [`engine/`](engine/) | LangGraph, Claude (Anthropic SDK), Tavily search |
| Eval | (in engine) | LangSmith — offline (50 golden sets) + online (LLM-as-judge) |
| Ops | [`OPS/`](OPS/) | Docker, GitHub Actions CI/CD, Azure AKS |

**Claude model tiers** (id — input/output per 1M tokens — context):

| Role | Model | Price | Context |
|---|---|---|---|
| Lead orchestrator · synthesizer · citation | `claude-opus-4-8` | $5 / $25 | 1M |
| Parallel research subagents | `claude-sonnet-4-6` | $3 / $15 | 1M |
| Light classification / routing | `claude-haiku-4-5` | $1 / $5 | 200K |

Engine uses the official `anthropic` Python SDK; default to adaptive thinking
(`thinking={"type": "adaptive"}`) and stream long generations.

## Repository layout

```
DeepResearch/
├── client/                 # React app             → client/CLAUDE.md
├── server/                 # FastAPI app           → server/CLAUDE.md
├── engine/                 # LangGraph multi-agent → engine/CLAUDE.md
├── OPS/                    # Docker · CI/CD · AKS   → OPS/CLAUDE.md
├── .skills/caveman/        # project skill (SKILL.md)
└── Documentation/          # deeper design docs
```

## Quickstart

**Prerequisites:** Node 20+, Python 3.12, Docker. Export keys:

```bash
export ANTHROPIC_API_KEY=...   # Claude
export TAVILY_API_KEY=...      # web search tool
export LANGSMITH_API_KEY=...   # evals + tracing
```

Run each layer from its folder (details in the local CLAUDE.md files):

```bash
cd engine && <see engine/CLAUDE.md>   # multi-agent graph
cd server && <see server/CLAUDE.md>   # FastAPI API
cd client && <see client/CLAUDE.md>   # React dev server
```

## Evaluation

Run with LangSmith. **Offline:** 50 curated golden-set queries with reference
answers. **Online:** LLM-as-judge scoring of live runs. See [`engine/CLAUDE.md`](engine/CLAUDE.md).

## Core principles

Built to enterprise / production standards:

- **Logging** — structured, centralized across all layers.
- **Exceptions** — centralized handling; no silent failures.
- **TDD** — pytest (server, engine) and Playwright (client); logic is validated
  against tests before it ships.
- **Workflow** — changes follow the [`caveman`](.skills/caveman/SKILL.md) skill and
  are gated through the `no-mistakes` pipeline (review → tests → lint → PR → CI).
  The caveman skill lives at [`.skills/caveman/SKILL.md`](.skills/caveman/SKILL.md).

## CI/CD & Ops

GitHub Actions builds and tests every push → publishes Docker images →
deploys to **Azure AKS**. See [`OPS/CLAUDE.md`](OPS/CLAUDE.md).

---

_Keep this file concise — it is loaded every call. Put implementation detail in the per-folder local CLAUDE.md files._
