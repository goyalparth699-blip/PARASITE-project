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


def create_document(
    db: Session,
    payload: DocumentCreate,
    user_id: uuid.UUID | None = None,
) -> Document:
    """Insert a new document record with status='pending'.

    Args:
        db: Active database session.
        payload: Validated creation data from the request body.
        user_id: Optional ID of the authenticated user creating the document.

    Returns:
        The newly created Document ORM instance.
    """
    doc = Document(
        user_id=user_id,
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


def get_document(
    db: Session,
    document_id: uuid.UUID,
    user_id: uuid.UUID | None = None,
) -> Document:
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
    # Enforce user-scoped access: documents with null user_id are legacy/unowned
    # and should NOT be visible to authenticated users either.
    if user_id is not None and doc.user_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document '{document_id}' not found.",
        )
    return doc


def list_documents(
    db: Session,
    *,
    user_id: uuid.UUID | None = None,
    status_filter: str | None = None,
    document_type_filter: str | None = None,
    file_type_filter: str | None = None,
    is_duplicate_filter: bool | None = None,
    review_required_filter: bool | None = None,
    date_range: str | None = None,
    search: str | None = None,
    sort_by: str = "created_at",
    sort_order: str = "desc",
    skip: int = 0,
    limit: int = 100,
) -> tuple[int, list[Document]]:
    """Return a filtered, sorted, paginated list of documents with a total count."""
    base_query = select(Document)

    # 0. User Ownership Filter
    if user_id is not None:
        base_query = base_query.where(Document.user_id == user_id)

    # 1. Status Filter
    if status_filter:
        base_query = base_query.where(Document.status == status_filter)

    # 2. Document Type Filter
    if document_type_filter:
        base_query = base_query.where(Document.document_type == document_type_filter)

    # 3. File Type Filter (based on mime_type or filename extension)
    if file_type_filter:
        ft = file_type_filter.lower().strip()
        if ft in ("pdf", "application/pdf"):
            base_query = base_query.where(
                (Document.mime_type.ilike("%pdf%")) | (Document.original_filename.ilike("%.pdf"))
            )
        elif ft in ("docx", "doc", "word"):
            base_query = base_query.where(
                (Document.mime_type.ilike("%word%")) | (Document.original_filename.ilike("%.docx")) | (Document.original_filename.ilike("%.doc"))
            )
        elif ft in ("image", "png", "jpg", "jpeg", "tiff"):
            base_query = base_query.where(
                (Document.mime_type.ilike("%image%")) | (Document.original_filename.ilike("%.png")) | (Document.original_filename.ilike("%.jpg")) | (Document.original_filename.ilike("%.jpeg")) | (Document.original_filename.ilike("%.tiff"))
            )
        elif ft in ("txt", "text"):
            base_query = base_query.where(
                (Document.mime_type.ilike("%text%")) | (Document.original_filename.ilike("%.txt"))
            )

    # 4. Duplicate boolean filter
    if is_duplicate_filter is not None:
        if is_duplicate_filter:
            base_query = base_query.where(Document.status == "duplicate")
        else:
            base_query = base_query.where(Document.status != "duplicate")

    # 5. Review required boolean filter
    if review_required_filter is not None:
        if review_required_filter:
            base_query = base_query.where(Document.status == "review_required")
        else:
            base_query = base_query.where(Document.status != "review_required")

    # 6. Date Range filter
    if date_range and date_range != "all":
        from datetime import datetime, timedelta, timezone
        now = datetime.now(timezone.utc)
        if date_range == "today":
            start_date = now.replace(hour=0, minute=0, second=0, microsecond=0)
            base_query = base_query.where(Document.created_at >= start_date)
        elif date_range == "7d":
            base_query = base_query.where(Document.created_at >= now - timedelta(days=7))
        elif date_range == "30d":
            base_query = base_query.where(Document.created_at >= now - timedelta(days=30))

    # 7. Search filter
    if search:
        s = f"%{search.strip()}%"
        base_query = base_query.where(
            (Document.original_filename.ilike(s))
            | (Document.stored_filename.ilike(s))
            | (Document.document_type.ilike(s))
            | (Document.extracted_text.ilike(s))
        )

    # Count total matching rows (before pagination)
    count_query = select(func.count()).select_from(base_query.subquery())
    total: int = db.execute(count_query).scalar_one()

    # 8. Dynamic Sorting
    sort_column = Document.created_at
    if sort_by == "original_filename":
        sort_column = Document.original_filename
    elif sort_by == "document_type":
        sort_column = Document.document_type
    elif sort_by == "file_size_bytes":
        sort_column = Document.file_size_bytes
    elif sort_by == "status":
        sort_column = Document.status
    elif sort_by == "updated_at":
        sort_column = Document.updated_at
    elif sort_by == "confidence_score":
        sort_column = Document.confidence_score

    order_clause = sort_column.asc() if sort_order.lower() == "asc" else sort_column.desc()

    # Apply ordering and pagination
    page_query = (
        base_query
        .options(selectinload(Document.logs))
        .order_by(order_clause)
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
