"""
PARASITE Backend — Health Check Endpoint
=========================================
GET /health returns a quick status probe.
GET /health/diagnostics returns individual service connectivity checks.
"""

from datetime import datetime, timezone
import os
import shutil
from typing import Optional

from fastapi import APIRouter
from pydantic import BaseModel

from app.core.config import settings

router = APIRouter()


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    timestamp: datetime


class ServiceStatus(BaseModel):
    name: str
    status: str  # "ok" | "error" | "unavailable"
    detail: Optional[str] = None


class DiagnosticsResponse(BaseModel):
    status: str
    timestamp: datetime
    services: list[ServiceStatus]


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Health check",
    description="Returns service status and current UTC timestamp.",
)
def health_check() -> HealthResponse:
    return HealthResponse(
        status="ok",
        service="PARASITE API",
        version="2.0.0",
        timestamp=datetime.now(timezone.utc),
    )


@router.get(
    "/health/diagnostics",
    response_model=DiagnosticsResponse,
    summary="Detailed service diagnostics",
    description="Checks connectivity to PostgreSQL, Ollama, and Tesseract.",
)
def diagnostics_check() -> DiagnosticsResponse:
    services: list[ServiceStatus] = []

    # 1. PostgreSQL
    services.append(_check_postgres())

    # 2. Ollama LLM
    services.append(_check_ollama())

    # 3. Tesseract OCR
    services.append(_check_tesseract())

    overall = "ok" if all(s.status == "ok" for s in services) else "degraded"

    return DiagnosticsResponse(
        status=overall,
        timestamp=datetime.now(timezone.utc),
        services=services,
    )


def _check_postgres() -> ServiceStatus:
    try:
        from app.db.session import SessionLocal
        from sqlalchemy import text
        db = SessionLocal()
        try:
            db.execute(text("SELECT 1"))
            ext = db.execute(
                text("SELECT extversion FROM pg_extension WHERE extname = 'vector'")
            ).scalar()
        finally:
            db.close()
        detail = (
            f"Connected to parasite_db (pgvector {ext})"
            if ext
            else "Connected to parasite_db (pgvector not installed)"
        )
        return ServiceStatus(name="postgresql", status="ok", detail=detail)
    except Exception as e:
        return ServiceStatus(name="postgresql", status="error", detail=str(e)[:200])


def _check_ollama() -> ServiceStatus:
    try:
        from app.services import ai_service

        health = ai_service.check_ollama_health()
        if health.get("healthy"):
            avail = health.get("available_models") or []
            missing = health.get("missing_models") or []
            detail = f"Models: {', '.join(avail[:6]) if avail else 'none loaded'}"
            if missing:
                detail += f" | Missing configured: {', '.join(missing)}"
            return ServiceStatus(
                name="ollama",
                status="ok" if not missing else "error",
                detail=detail,
            )
        return ServiceStatus(
            name="ollama",
            status=health.get("status", "unavailable"),
            detail=health.get("error") or "Ollama unavailable",
        )
    except Exception as e:
        return ServiceStatus(name="ollama", status="unavailable", detail=str(e)[:200])


def _check_tesseract() -> ServiceStatus:
    try:
        import subprocess

        binary = None
        if settings.tesseract_cmd and os.path.exists(settings.tesseract_cmd):
            binary = settings.tesseract_cmd
        else:
            binary = shutil.which("tesseract")

        if not binary:
            return ServiceStatus(
                name="tesseract",
                status="unavailable",
                detail="Tesseract binary not found on PATH or TESSERACT_CMD",
            )

        result = subprocess.run(
            [binary, "--version"],
            capture_output=True, text=True, timeout=5,
        )
        if result.returncode == 0:
            version_line = result.stdout.strip().split("\n")[0] if result.stdout else result.stderr.strip().split("\n")[0]
            return ServiceStatus(name="tesseract", status="ok", detail=f"{version_line} ({binary})")
        return ServiceStatus(name="tesseract", status="error", detail=result.stderr[:200])
    except FileNotFoundError:
        return ServiceStatus(name="tesseract", status="unavailable", detail="Tesseract binary not found")
    except Exception as e:
        return ServiceStatus(name="tesseract", status="error", detail=str(e)[:200])
