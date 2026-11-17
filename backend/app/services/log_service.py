"""
PARASITE Backend — Processing Log Service
==========================================
Handles recording and retrieving lifecycle logs for documents.
"""

import uuid
from typing import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.processing_log import ProcessingLog
from app.models.document import Document


def record_log(
    db: Session,
    document_id: uuid.UUID,
    stage: str,
    status: str,
    message: str,
) -> ProcessingLog:
    """Create and persist a processing log entry."""
    entry = ProcessingLog(
        document_id=document_id,
        stage=stage,
        status=status,
        message=message,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry


def get_document_logs(db: Session, document_id: uuid.UUID) -> Sequence[ProcessingLog]:
    """Retrieve all logs for a given document ordered chronologically."""
    stmt = (
        select(ProcessingLog)
        .where(ProcessingLog.document_id == document_id)
        .order_by(ProcessingLog.created_at.asc())
    )
    return db.execute(stmt).scalars().all()


def get_recent_logs(
    db: Session,
    limit: int = 100,
    user_id: uuid.UUID | None = None,
) -> Sequence[ProcessingLog]:
    """Retrieve recent processing logs, scoped to user if provided, ordered latest first."""
    if user_id is not None:
        stmt = (
            select(ProcessingLog)
            .join(Document, ProcessingLog.document_id == Document.id)
            .where(Document.user_id == user_id)
            .order_by(ProcessingLog.created_at.desc())
            .limit(limit)
        )
    else:
        stmt = (
            select(ProcessingLog)
            .order_by(ProcessingLog.created_at.desc())
            .limit(limit)
        )
    return db.execute(stmt).scalars().all()
