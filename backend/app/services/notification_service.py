"""
PARASITE Backend — Notification Service
=======================================
Manages in-app notifications for document processing outcomes and system alerts.
"""

import uuid
from typing import Any

from sqlalchemy import desc, func, select, update
from sqlalchemy.orm import Session

from app.models.notification import Notification


def create_notification(
    db: Session,
    user_id: uuid.UUID,
    notification_type: str,
    title: str,
    message: str,
    document_id: uuid.UUID | None = None,
) -> Notification:
    """Create and persist a new in-app notification for a user."""
    notification = Notification(
        user_id=user_id,
        notification_type=notification_type,
        title=title[:255],
        message=message,
        document_id=document_id,
    )
    db.add(notification)
    db.commit()
    db.refresh(notification)
    return notification


def get_notifications(
    db: Session,
    user_id: uuid.UUID,
    unread_only: bool = False,
    limit: int = 50,
) -> list[Notification]:
    """Retrieve notifications for a user ordered newest first."""
    stmt = select(Notification).where(Notification.user_id == user_id)
    if unread_only:
        stmt = stmt.where(Notification.is_read.is_(False))
    stmt = stmt.order_by(desc(Notification.created_at)).limit(limit)
    return list(db.scalars(stmt).all())


def mark_read(
    db: Session,
    user_id: uuid.UUID,
    notification_id: uuid.UUID,
) -> bool:
    """Mark a single notification as read after verifying user ownership."""
    stmt = select(Notification).where(
        Notification.id == notification_id,
        Notification.user_id == user_id,
    )
    notification = db.scalars(stmt).first()
    if notification is None:
        return False

    if not notification.is_read:
        notification.is_read = True
        db.commit()
    return True


def mark_all_read(db: Session, user_id: uuid.UUID) -> int:
    """Mark all unread notifications for a user as read and return the updated count."""
    stmt = (
        update(Notification)
        .where(
            Notification.user_id == user_id,
            Notification.is_read.is_(False),
        )
        .values(is_read=True)
    )
    result = db.execute(stmt)
    db.commit()
    return int(result.rowcount or 0)


def get_unread_count(db: Session, user_id: uuid.UUID) -> int:
    """Return the total number of unread notifications for a user."""
    stmt = select(func.count(Notification.id)).where(
        Notification.user_id == user_id,
        Notification.is_read.is_(False),
    )
    return int(db.scalar(stmt) or 0)


def notify_processing_result(
    db: Session,
    user_id: uuid.UUID | None,
    document: Any,
    status: str,
) -> Notification | None:
    """Create a processing result notification based on the document outcome status."""
    if user_id is None:
        return None

    filename = getattr(document, "original_filename", None) or "Document"
    document_id = getattr(document, "id", None)
    document_type = getattr(document, "document_type", None)
    error_detail = getattr(document, "error_detail", None)

    alias_map = {
        "processed": "success",
        "failed": "failure",
        "review_required": "review",
    }
    normalized = (status or "").strip().lower()
    canonical = alias_map.get(normalized, normalized)

    status_templates: dict[str, tuple[str, str, str]] = {
        "success": (
            "processing_success",
            "Document Processed",
            (
                f"'{filename}' was successfully processed"
                + (f" as {document_type}." if document_type else ".")
            ),
        ),
        "failure": (
            "processing_failure",
            "Processing Failed",
            (
                f"Processing failed for '{filename}'."
                + (f" Reason: {error_detail}" if error_detail else "")
            ),
        ),
        "duplicate": (
            "duplicate_found",
            "Duplicate Document Detected",
            f"'{filename}' was flagged as a duplicate of an existing document.",
        ),
        "review": (
            "review_required",
            "Review Required",
            (
                f"'{filename}' requires manual review."
                + (f" Details: {error_detail}" if error_detail else "")
            ),
        ),
    }

    notification_type, title, message = status_templates.get(
        canonical,
        (
            "system",
            f"Document Update: {normalized or 'status'}",
            f"Processing status for '{filename}' changed to '{status}'.",
        ),
    )

    return create_notification(
        db=db,
        user_id=user_id,
        notification_type=notification_type,
        title=title,
        message=message,
        document_id=document_id,
    )
