"""
PARASITE Backend — Watched Folder ORM Model
============================================
SQLAlchemy model representing a monitored filesystem folder for document intake.
"""

import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import TIMESTAMP, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class WatchedFolder(Base):
    """Represents a folder monitored by the background watcher service."""

    __tablename__ = "watched_folders"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    folder_path: Mapped[str] = mapped_column(String(500), nullable=False, index=True)

    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    process_automatically: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    move_processed: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    detect_duplicates: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    run_ocr: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    run_ai: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    require_review: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    processed_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_activity_at: Mapped[datetime | None] = mapped_column(
        TIMESTAMP(timezone=True),
        nullable=True,
    )
    status: Mapped[str] = mapped_column(String(32), default="active", nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
