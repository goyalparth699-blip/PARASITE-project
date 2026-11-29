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
from app.services.user_service import seed_default_demo_user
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
    try:
        with SessionLocal() as db:
            seed_default_demo_user(db)
            logger.info("Checked/seeded default viva demonstration user.")
    except Exception as exc:
        logger.warning("Startup demo seed check warning: %s", exc)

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
        "Provides document record management for the PARASITE dashboard."
    ),
    version="1.0.0",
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

app.include_router(health.router, tags=["Health"])
app.include_router(auth.router, prefix="/api", tags=["Authentication"])
app.include_router(oauth.router, prefix="/api", tags=["OAuth"])
app.include_router(documents.router, prefix="/api", tags=["Documents"])
app.include_router(analytics.router, prefix="/api", tags=["Analytics"])
app.include_router(watched_folders.router, prefix="/api", tags=["Watched Folders"])
app.include_router(user_settings.router, prefix="/api", tags=["Settings"])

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
