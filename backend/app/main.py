"""
PARASITE Backend — Application Entry Point
==========================================
FastAPI application factory with CORS, router registration,
startup events, and global exception handling.
"""

from contextlib import asynccontextmanager
import logging
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.db.session import SessionLocal
from app.api.routes import (
    analytics,
    auth,
    documents,
    health,
    oauth,
    settings as user_settings,
    watched_folders,
)

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application startup and shutdown hooks."""
    # Start filesystem watcher for any active registered folders
    try:
        from app.services import watcher_service
        watcher_service.start_watcher()
    except Exception as exc:
        logger.warning("Startup watcher initialization warning: %s", exc)

    yield

    try:
        from app.services import watcher_service
        watcher_service.stop_watcher()
    except Exception as exc:
        logger.warning("Shutdown watcher stop warning: %s", exc)


# ── Application factory ────────────────────────────────────────────────────

app = FastAPI(
    title="PARASITE API",
    description=(
        "Process Automation & Recognition System for Intelligent Task Execution. "
        "Full Phase I–V intelligent document automation platform with RAG, "
        "semantic search, workflows, and AI-powered insights."
    ),
    version="2.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# ── CORS ───────────────────────────────────────────────────────────────────

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ────────────────────────────────────────────────────────────────

# Phase I–III routes
app.include_router(health.router, tags=["Health"])
app.include_router(auth.router, prefix="/api", tags=["Authentication"])
app.include_router(oauth.router, prefix="/api", tags=["OAuth"])
app.include_router(documents.router, prefix="/api", tags=["Documents"])
app.include_router(analytics.router, prefix="/api", tags=["Analytics"])
app.include_router(watched_folders.router, prefix="/api", tags=["Watched Folders"])
app.include_router(user_settings.router, prefix="/api", tags=["Settings"])

# Phase IV–V routes (lazy import to avoid circular deps during startup)
def _register_phase_iv_v_routes() -> None:
    """Register Phase IV/V routers. Wrapped to handle missing modules gracefully."""
    try:
        from app.api.routes import search, chat, notifications, comparisons, workflows, insights, audit
        app.include_router(search.router, tags=["Semantic Search"])
        app.include_router(chat.router, tags=["Chat / Assistant"])
        app.include_router(notifications.router, tags=["Notifications"])
        app.include_router(comparisons.router, tags=["Comparisons"])
        app.include_router(workflows.router, tags=["Workflows"])
        app.include_router(insights.router, tags=["AI Insights"])
        app.include_router(audit.router, tags=["Audit"])
    except ImportError as e:
        logger.warning("Phase IV/V routes not fully available: %s", e)

_register_phase_iv_v_routes()

# ── Global exception handler ───────────────────────────────────────────────

@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Return a structured error for any unhandled exception.

    Intentionally does not expose internal stack traces or SQL details.
    """
    return JSONResponse(
        status_code=500,
        content={
            "detail": "An internal server error occurred.",
            "type": type(exc).__name__,
        },
    )
