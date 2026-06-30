"""FastAPI app assembly: lifespan, middleware, routes, engine wiring."""

from __future__ import annotations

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
    app.state.runner = runner or StubEngineRunner(step_delay=settings.stub_step_delay)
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
