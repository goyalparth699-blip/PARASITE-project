"""
PARASITE Backend — Health Check Endpoint
=========================================
Single GET /health route that returns the service name, version, and
current UTC timestamp. Useful for load-balancer health probes and
quick sanity checks during development.
"""

from datetime import datetime, timezone

from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter()


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    timestamp: datetime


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
        version="1.0.0",
        timestamp=datetime.now(timezone.utc),
    )
