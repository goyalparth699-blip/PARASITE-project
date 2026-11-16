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
- Supports Phase II deterministic automation metadata (SHA-256, paths).
- Supports Phase III intelligent metadata (extracted text, structured fields, confidence).
"""

import uuid
from datetime import datetime, timezone
from typing import TYPE_CHECKING, Any

from sqlalchemy import BigInteger, Enum, Float, ForeignKey, JSON, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base

if TYPE_CHECKING:
    from app.models.processing_log import ProcessingLog


class DocumentStatus(str):
    """Allowed values for document.status across all project phases."""

    PENDING = "pending"
    PROCESSING = "processing"
    PROCESSED = "processed"
    FAILED = "failed"
    DUPLICATE = "duplicate"
    REVIEW_REQUIRED = "review_required"


# Valid status strings used in the SQLAlchemy Enum definition
DOCUMENT_STATUS_VALUES = (
    "pending",
    "processing",
    "processed",
    "failed",
    "duplicate",
    "review_required",
)


class Document(Base):
    """Persistent record representing a document tracked by PARASITE."""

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

    stored_filename: Mapped[str | None] = mapped_column(
        String(512),
        nullable=True,
        doc="Deterministic filename used when organizing the file in storage.",
    )

    file_path: Mapped[str | None] = mapped_column(
        String(1024),
        nullable=True,
        doc="Absolute or relative filesystem path to the organized document.",
    )

    document_type: Mapped[str | None] = mapped_column(
        String(128),
        nullable=True,
        doc="Category or classified type (e.g. 'Invoice', 'Certificate', 'Report', 'Application', 'Other').",
    )

    mime_type: Mapped[str | None] = mapped_column(
        String(128),
        nullable=True,
        doc="Detected MIME type (e.g. 'application/pdf', 'image/png').",
    )

    file_size_bytes: Mapped[int | None] = mapped_column(
        BigInteger,
        nullable=True,
        doc="File size in bytes. Null when the file has not been ingested yet.",
    )

    sha256_hash: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
        index=True,
        doc="SHA-256 cryptographic hash of document content for duplicate detection.",
    )

    # ── Processing & Status ─────────────────────────────────────────────────
    status: Mapped[str] = mapped_column(
        Enum(*DOCUMENT_STATUS_VALUES, name="document_status", values_callable=lambda x: [str(e) for e in x]),
        nullable=False,
        default=DocumentStatus.PENDING,
        server_default="pending",
        doc="Current processing status of the document.",
    )

    error_detail: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
        doc="Human-readable error message populated when status='failed' or 'review_required'.",
    )

    # ── Intelligent Document Processing (Phase III) ─────────────────────────
    extracted_text: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
        doc="Normalized text extracted from document body or OCR.",
    )

    extracted_metadata: Mapped[dict[str, Any] | None] = mapped_column(
        JSON,
        nullable=True,
        doc="Structured key-value fields validated and extracted by AI.",
    )

    confidence_score: Mapped[float | None] = mapped_column(
        Float,
        nullable=True,
        doc="Calculated heuristic or model confidence score (0.0 to 1.0).",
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

    # ── User ownership ──────────────────────────────────────────────────────
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
        doc="Optional owning user UUID.",
    )

    # ── Relationships ───────────────────────────────────────────────────────
    logs: Mapped[list["ProcessingLog"]] = relationship(
        "ProcessingLog",
        back_populates="document",
        cascade="all, delete-orphan",
        order_by="ProcessingLog.created_at.asc()",
    )

    def __repr__(self) -> str:
        return f"<Document id={self.id} filename={self.original_filename!r} status={self.status}>"
