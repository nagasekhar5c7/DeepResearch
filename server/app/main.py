"""FastAPI app assembly: lifespan, middleware, routes, engine wiring."""

from __future__ import annotations

import os
import sys
import types
from pathlib import Path

# ── Bootstrap ─────────────────────────────────────────────────────────────────
# Add the repo root (DeepResearch/) to sys.path so `engine` is importable.
_REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

# Load .env from repo root (strips leading/trailing whitespace from values).
try:
    from dotenv import load_dotenv
    load_dotenv(_REPO_ROOT / ".env", override=False)
except ImportError:
    pass

# When uvicorn is launched from server/ as `uvicorn app.main:app`, modules are
# registered under `app.*`.  Engine imports them as `server.app.*`.  Pre-load
# the engine sub-modules we need, then alias `app.*` → `server.app.*` so both
# paths resolve to the same module objects (same RunEvent class identity).
if "app" in sys.modules and "server" not in sys.modules:
    import app.engine.events   # noqa: PLC0415  — pre-load before aliasing
    import app.engine.runner   # noqa: PLC0415

    _server_ns = types.ModuleType("server")
    _server_ns.__path__ = []   # mark as package
    sys.modules.setdefault("server", _server_ns)
    sys.modules.setdefault("server.app", sys.modules["app"])
    for _mod_key, _mod_val in list(sys.modules.items()):
        if _mod_key.startswith("app."):
            sys.modules.setdefault("server." + _mod_key, _mod_val)
# ─────────────────────────────────────────────────────────────────────────────

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .api.runs import router as runs_router
from .config import Settings, get_settings
from .engine.runner import EngineRunner
from .engine.stub import StubEngineRunner
from .errors import install_exception_handlers
from .hub import RunHub
from .logging import get_logger, setup_logging
from .store import Store

log = get_logger("deepresearch.main")


def create_app(
    *,
    settings: Settings | None = None,
    runner: EngineRunner | None = None,
) -> FastAPI:
    settings = settings or get_settings()
    setup_logging(settings.log_level)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.store.init_db()
        log.info("startup", extra={"ctx_db": str(settings.db_path)})
        yield
        log.info("shutdown")

    app = FastAPI(title="DeepResearch API", version="0.1.0", lifespan=lifespan)

    # Shared state. Engine runner defaults to the in-process stub; the real
    # LangGraph engine is injected here once available.
    app.state.settings = settings
    app.state.store = Store(settings.db_path)
    app.state.hub = RunHub()
    if runner is None:
        if os.getenv("ANTHROPIC_API_KEY") and os.getenv("TAVILY_API_KEY"):
            from engine import LangGraphEngineRunner  # noqa: PLC0415
            runner = LangGraphEngineRunner()
            log.info("engine_runner=langgraph")
        else:
            runner = StubEngineRunner(step_delay=settings.stub_step_delay)
            log.info("engine_runner=stub (set ANTHROPIC_API_KEY + TAVILY_API_KEY to use real engine)")
    app.state.runner = runner
    app.state.tasks = set()

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    install_exception_handlers(app)

    @app.get("/health")
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    app.include_router(runs_router)
    return app


app = create_app()
