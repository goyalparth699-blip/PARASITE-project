"""
PARASITE Backend — Document Service Layer
==========================================
Encapsulates all database operations for documents.
Route handlers call these functions instead of writing SQL/ORM queries
directly, keeping the API layer thin and the business logic testable.
"""

import uuid

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models.document import Document
from app.schemas.document import DocumentCreate, DocumentUpdate


def create_document(db: Session, payload: DocumentCreate) -> Document:
    """Insert a new document record with status='pending'.

    Args:
        db: Active database session.
        payload: Validated creation data from the request body.

    Returns:
        The newly created Document ORM instance.
    """
    doc = Document(
        original_filename=payload.original_filename,
        document_type=payload.document_type,
        file_size_bytes=payload.file_size_bytes,
        stored_filename=getattr(payload, "stored_filename", None),
        file_path=getattr(payload, "file_path", None),
        mime_type=getattr(payload, "mime_type", None),
        sha256_hash=getattr(payload, "sha256_hash", None),
        status="pending",
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return doc


def get_document(db: Session, document_id: uuid.UUID) -> Document:
    """Retrieve a single document by its UUID with logs loaded.

    Raises:
        HTTPException 404: When no document with the given ID exists.
    """
    stmt = (
        select(Document)
        .options(selectinload(Document.logs))
        .where(Document.id == document_id)
    )
    doc = db.execute(stmt).scalars().first()
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document '{document_id}' not found.",
        )
    return doc


def list_documents(
    db: Session,
    *,
    status_filter: str | None = None,
    search: str | None = None,
    skip: int = 0,
    limit: int = 100,
) -> tuple[int, list[Document]]:
    """Return a filtered, paginated list of documents with a total count.

    Args:
        db: Active database session.
        status_filter: When provided, only return documents with this status.
        search: Case-insensitive substring match against original_filename.
        skip: Number of records to skip (for pagination).
        limit: Maximum number of records to return.

    Returns:
        Tuple of (total_matching_count, page_of_documents).
    """
    base_query = select(Document)

    if status_filter:
        base_query = base_query.where(Document.status == status_filter)

    if search:
        base_query = base_query.where(
            Document.original_filename.ilike(f"%{search}%")
        )

    # Count total matching rows (before pagination)
    count_query = select(func.count()).select_from(base_query.subquery())
    total: int = db.execute(count_query).scalar_one()

    # Apply ordering and pagination
    page_query = (
        base_query
        .options(selectinload(Document.logs))
        .order_by(Document.created_at.desc())
        .offset(skip)
        .limit(limit)
    )
    documents = list(db.execute(page_query).scalars().all())

    return total, documents


def update_document(
    db: Session,
    document_id: uuid.UUID,
    payload: DocumentUpdate,
) -> Document:
    """Apply a partial update to an existing document record.

    Only fields explicitly set in the request body are modified.
    Uses Pydantic's model_dump(exclude_unset=True) to distinguish
    'field not sent' from 'field set to null'.

    Raises:
        HTTPException 404: When the document does not exist.
    """
    doc = get_document(db, document_id)

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(doc, field, value)

    db.commit()
    db.refresh(doc)
    return doc
