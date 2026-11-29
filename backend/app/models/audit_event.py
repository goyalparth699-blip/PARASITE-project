"""
PARASITE Backend — Audit Event ORM Model
===========================================
Tracks important system actions for security auditing.
"""

import uuid
from datetime import datetime, timezone

from sqlalchemy import ForeignKey, JSON, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class AuditEvent(Base):
    """An audit trail event recording important system actions."""

    __tablename__ = "audit_events"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4,
    )
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    action: Mapped[str] = mapped_column(
        String(50), nullable=False, index=True,
        doc="Action: 'login', 'register', 'upload', 'process', 'review', 'approve', 'delete', 'settings_change', 'workflow_create'",
    )
    entity_type: Mapped[str | None] = mapped_column(
        String(50), nullable=True,
        doc="Type of entity: 'document', 'user', 'watched_folder', 'workflow', 'settings'",
    )
    entity_id: Mapped[str | None] = mapped_column(
        String(64), nullable=True,
    )
    details: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
    )
