# server — DeepResearch Backend

FastAPI service. Exposes the research API, validates requests, invokes the
`engine` multi-agent graph, and streams results back to the `client`.

## Stack
- Python 3.12, FastAPI
- **SQLite** — run persistence (status, report, sources, history); survives restart, no extra infra
- **In-process engine** — imports the [engine](../engine/CLAUDE.md) and consumes
  LangGraph `astream`/`astream_events`, re-emitting as SSE (monorepo, single deploy)
- **SSE** — `text/event-stream` for the live run
- pytest for unit/integration tests (TDD)

## Local setup
```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
pytest
```

### Environment variables
| Variable | Default | Purpose |
|---|---|---|
| `DEEPRESEARCH_DB` | `server/deepresearch.db` | SQLite file path |
| `DEEPRESEARCH_CORS` | `http://localhost:5173` | Comma-separated allowed origins |
| `DEEPRESEARCH_LOG_LEVEL` | `INFO` | Logging level |
| `DEEPRESEARCH_STUB_DELAY` | `0.05` | Per-step delay (s) for the stub engine |

## Project structure
```
server/
├── app/
│   ├── main.py          # FastAPI app factory, lifespan, middleware (CORS), router mount
│   ├── config.py        # Settings from env vars
│   ├── orchestrator.py  # background task: drive engine events → hub + SQLite
│   ├── hub.py           # in-memory pub/sub (RunChannel, RunHub) for SSE fan-out
│   ├── schemas.py       # Pydantic request/response models (wire contract)
│   ├── store.py         # SQLite persistence (runs, reports, sources)
│   ├── logging.py       # structured JSON logging config
│   ├── errors.py        # centralized exception handlers
│   ├── api/
│   │   └── runs.py      # route handlers: POST /runs, GET /runs, /stream, /sources
│   └── engine/
│       ├── runner.py    # EngineRunner protocol (interface for real + stub runners)
│       ├── events.py    # RunEvent dataclass + EventType constants
│       └── stub.py      # StubEngineRunner: full fake pipeline, no API keys needed
└── tests/               # pytest unit + integration
```

## API contract (keep in sync with [../client/CLAUDE.md](../client/CLAUDE.md))
| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | liveness probe → `{ status: "ok" }` |
| `POST` | `/runs` | submit query + run controls (depth, effort, max_subagents) → `{ id, status }`; kicks off the engine run |
| `GET` | `/runs/:id/stream` | SSE event stream — pipeline stages, subagent cards, lead log, metrics, tokens |
| `GET` | `/runs/:id` | run status + final report |
| `GET` | `/runs/:id/sources` | claim ↔ source spans |
| `GET` | `/runs` | history list (status, tokens, cost, quality) |

Request/response shapes are Pydantic models in `app/schemas.py`. The client expects
these exact paths — do not rename without updating the client doc too.

## Streaming (engine → SSE)
- On `POST /runs`, persist a new run (status `running`) and start the engine graph.
- Consume the engine's `astream_events` in-process; translate each event into an
  SSE frame the client's `useRunStream` understands (stage transitions, subagent
  status, lead log lines, running token/cost metrics).
- On completion, persist the final report + source spans and mark status `done`
  (or `error`). `GET /runs/:id` and `/sources` then serve the stored result.
- Stream long generations; never buffer the whole report before emitting.

## Persistence (SQLite)
- Tables for runs, reports, source spans. History endpoint reads from here.
- Single file DB (path via env/config); migrations TODO once schema settles.

## Responsibilities
- Request/response contracts (Pydantic), input validation, rate limiting (TODO).
- **Auth: none for now** — open API; gate it (API key / JWT) before any non-local
  deployment. Tracked as TODO.
- Centralized structured logging and exception handling — no silent failures.
- Delegates all research work to the [engine](../engine/CLAUDE.md); the server
  never calls Claude or Tavily directly.

See the [global CLAUDE.md](../CLAUDE.md) for the overall architecture.
