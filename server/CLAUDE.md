# server — DeepResearch Backend

FastAPI service. Exposes the research API, validates requests, invokes the
`engine` multi-agent graph, and streams results back to the `client`.

## Stack
- Python 3.12, FastAPI
- pytest for unit/integration tests (TDD)

## Local setup (TODO: finalize once scaffolded)
```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
pytest
```

## Responsibilities
- Request/response contracts, auth, rate limiting.
- Centralized structured logging and exception handling.
- Delegates all research work to the [engine](../engine/CLAUDE.md).

See the [global CLAUDE.md](../CLAUDE.md) for the overall architecture.
