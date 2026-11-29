"""
PARASITE Backend — Insights API Routes
======================================
RESTful endpoint for document intelligence insights and recommendations.
"""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.auth_deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.services import insights_service

router = APIRouter(prefix="/api/insights")


@router.get("")
def get_insights(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Return generated document intelligence insights for the authenticated user."""
    return insights_service.generate_insights(db, user.id)
