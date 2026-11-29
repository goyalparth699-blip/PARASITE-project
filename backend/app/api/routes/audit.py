"""
PARASITE Backend — Audit API Routes
===================================
Endpoints for querying security and system audit log entries.
"""

from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.auth_deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.services import audit_service

router = APIRouter(prefix="/api/audit", tags=["Audit"])


@router.get("")
def get_audit_log(
    action: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Return audit log entries for the current user."""
    return audit_service.get_audit_log(
        db,
        user_id=user.id,
        action=action,
        limit=limit,
    )
