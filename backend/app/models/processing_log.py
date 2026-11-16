"""
PARASITE Backend — Processing Log Model
========================================
SQLAlchemy 2.x model representing an audit log entry for a document processing event.
Maps to the `processing_logs` table.
"""

import uuid
from datetime import datetime, timezone
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base

if TYPE_CHECKING:
    from app.models.document import Document


class ProcessingLog(Base):
    """Audit record capturing an individual pipeline event for a document."""

    __tablename__ = "processing_logs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        doc="Unique identifier for the processing log entry.",
    )

    document_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
        doc="Reference to the parent document record.",
    )

    stage: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        doc="Processing stage (e.g. 'intake', 'validation', 'hashing', 'duplicate_check', 'ocr', 'classification', 'organization').",
    )

    status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="info",
        doc="Log level or status outcome (e.g. 'info', 'success', 'warning', 'error').",
    )

    message: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        doc="Human-readable description of the log event.",
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
        doc="UTC timestamp when the log entry was recorded.",
    )

    document: Mapped["Document"] = relationship(
        "Document",
        back_populates="logs",
    )

    def __repr__(self) -> str:
        return f"<ProcessingLog stage={self.stage!r} status={self.status!r} message={self.message[:30]!r}>"
