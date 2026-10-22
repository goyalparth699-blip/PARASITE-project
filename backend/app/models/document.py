"""
PARASITE Backend — Document ORM Model
======================================
SQLAlchemy 2.x model representing a document record in PostgreSQL.
Maps to the `documents` table.

Design notes:
- UUID primary key avoids sequential ID guessing.
- ENUM stored as a native PostgreSQL type for integrity.
- Timestamps use TIMESTAMPTZ (timezone-aware) to avoid ambiguity.
- updated_at is auto-refreshed on every UPDATE via onupdate.
"""

import uuid
from datetime import datetime, timezone

from sqlalchemy import BigInteger, Enum, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class DocumentStatus(str):
    """Allowed values for document.status.

    Defined as plain strings so they can be compared easily in Python,
    while the SQLAlchemy Enum enforces the constraint at the DB level.
    """

    PENDING = "pending"
    PROCESSING = "processing"
    PROCESSED = "processed"
    FAILED = "failed"


# Valid status strings used in the SQLAlchemy Enum definition
DOCUMENT_STATUS_VALUES = ("pending", "processing", "processed", "failed")


class Document(Base):
    """Persistent record representing a document tracked by PARASITE.

    In Phase 1, records are created manually (via API) to represent
    documents that will be processed in future phases. Actual file
    ingestion is a Phase 2 capability.
    """

    __tablename__ = "documents"

    # ── Identifier ─────────────────────────────────────────────────────────
    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        doc="Stable UUID primary key — safe to expose in URLs and API responses.",
    )

    # ── File metadata ───────────────────────────────────────────────────────
    original_filename: Mapped[str] = mapped_column(
        String(512),
        nullable=False,
        doc="Original file name as provided by the uploader or automation source.",
    )

    document_type: Mapped[str | None] = mapped_column(
        String(128),
        nullable=True,
        doc="MIME type (e.g. 'application/pdf') or user-defined category.",
    )

    file_size_bytes: Mapped[int | None] = mapped_column(
        BigInteger,
        nullable=True,
        doc="File size in bytes. Null when the file has not been ingested yet.",
    )

    # ── Processing ──────────────────────────────────────────────────────────
    status: Mapped[str] = mapped_column(
        Enum(*DOCUMENT_STATUS_VALUES, name="document_status"),
        nullable=False,
        default="pending",
        server_default="pending",
        doc="Current processing status of the document.",
    )

    error_detail: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
        doc="Human-readable error message populated when status='failed'.",
    )

    # ── Timestamps ──────────────────────────────────────────────────────────
    created_at: Mapped[datetime] = mapped_column(
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
        doc="UTC timestamp of record creation.",
    )

    updated_at: Mapped[datetime] = mapped_column(
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
        onupdate=lambda: datetime.now(timezone.utc),
        doc="UTC timestamp of last modification.",
    )

    def __repr__(self) -> str:
        return f"<Document id={self.id} filename={self.original_filename!r} status={self.status}>"
