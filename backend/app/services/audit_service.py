"""
PARASITE Backend — Audit Service
==================================
Handles recording and querying security and system audit events.
"""

import uuid

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.models.audit_event import AuditEvent


def _normalize_user_id(user_id: uuid.UUID | str | None) -> uuid.UUID | None:
    """Coerce string UUIDs to uuid.UUID instances when provided."""
    return uuid.UUID(user_id) if isinstance(user_id, str) else user_id


def log_event(
    db: Session,
    user_id: uuid.UUID | str | None,
    action: str,
    entity_type: str | None = None,
    entity_id: str | uuid.UUID | None = None,
    details: dict | None = None,
) -> AuditEvent:
    """Create and persist an audit event entry."""
    event = AuditEvent(
        user_id=_normalize_user_id(user_id),
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        details=details,
    )
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


def get_audit_log(
    db: Session,
    user_id: uuid.UUID | str | None = None,
    action: str | None = None,
    limit: int = 100,
) -> list[AuditEvent]:
    """Retrieve audit events filtered by optional user_id and action, ordered latest first."""
    stmt = select(AuditEvent)
    if user_id is not None:
        stmt = stmt.where(AuditEvent.user_id == _normalize_user_id(user_id))
    if action is not None:
        stmt = stmt.where(AuditEvent.action == action)
    stmt = stmt.order_by(desc(AuditEvent.created_at)).limit(limit)
    return list(db.execute(stmt).scalars().all())
