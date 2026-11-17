"""
PARASITE Backend — Analytics API Routes
========================================
RESTful endpoint for dashboard analytics and document distribution metrics.
"""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.user import User
from app.api.auth_deps import get_optional_current_user
from app.schemas.analytics import DashboardAnalyticsResponse
from app.services import analytics_service

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get(
    "",
    response_model=DashboardAnalyticsResponse,
    summary="Get aggregated dashboard analytics",
    description="Returns document distributions, outcome counts, daily trends, and summary metrics.",
)
def get_analytics(
    time_range: str = Query(
        default="all",
        description="Time filter: 'today', '7d', '30d', or 'all'",
    ),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_current_user),
) -> DashboardAnalyticsResponse:
    return analytics_service.get_dashboard_analytics(
        db,
        time_range=time_range,
        user_id=current_user.id if current_user else None,
    )
