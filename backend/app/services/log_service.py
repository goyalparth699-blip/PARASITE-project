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


def get_recent_logs(db: Session, limit: int = 100) -> Sequence[ProcessingLog]:
    """Retrieve recent processing logs across all documents ordered latest first."""
    stmt = (
        select(ProcessingLog)
        .order_by(ProcessingLog.created_at.desc())
        .limit(limit)
    )
    return db.execute(stmt).scalars().all()
