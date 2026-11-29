"""
PARASITE Backend — Notifications API Routes
===========================================
RESTful endpoints for listing, counting, and acknowledging user notifications.
"""

import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session

from app.api.auth_deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.services import notification_service

router = APIRouter(prefix="/api/notifications")


class NotificationResponse(BaseModel):
    """Serialized representation of an in-app notification."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    notification_type: str
    title: str
    message: str
    document_id: uuid.UUID | None = None
    is_read: bool
    created_at: datetime


@router.get("", response_model=list[NotificationResponse])
def list_notifications(
    unread_only: bool = Query(default=False),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[NotificationResponse]:
    """List notifications for the authenticated user."""
    notifications = notification_service.get_notifications(
        db,
        user.id,
        unread_only=unread_only,
        limit=limit,
    )
    return [NotificationResponse.model_validate(n) for n in notifications]


@router.get("/count")
def get_unread_notification_count(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, int]:
    """Return the unread notification count for the authenticated user."""
    return {"count": notification_service.get_unread_count(db, user.id)}


@router.post("/{notification_id}/read")
def mark_notification_read(
    notification_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, bool]:
    """Mark a single notification as read."""
    updated = notification_service.mark_read(db, user.id, notification_id)
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found",
        )
    return {"ok": True}


@router.post("/read-all")
def mark_all_notifications_read(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, int]:
    """Mark all unread notifications for the authenticated user as read."""
    count = notification_service.mark_all_read(db, user.id)
    return {"count": count}
