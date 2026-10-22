"""
PARASITE Backend — Document API Routes
========================================
RESTful endpoints for document record management.

Routes:
  POST   /api/documents              — create a record
  GET    /api/documents              — list records (with filtering)
  GET    /api/documents/{id}         — retrieve one record
  PATCH  /api/documents/{id}         — partial update

All responses use Pydantic schemas; ORM models never leak to the client.
"""

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.document import (
    DocumentCreate,
    DocumentListResponse,
    DocumentResponse,
    DocumentUpdate,
)
from app.services import document_service

router = APIRouter()


@router.post(
    "/documents",
    response_model=DocumentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a document record",
    description=(
        "Creates a new document record with status='pending'. "
        "In Phase 1, this represents a document that will be processed in a future phase."
    ),
)
def create_document(
    payload: DocumentCreate,
    db: Session = Depends(get_db),
) -> DocumentResponse:
    doc = document_service.create_document(db, payload)
    return DocumentResponse.model_validate(doc)


@router.get(
    "/documents",
    response_model=DocumentListResponse,
    summary="List document records",
    description="Returns all document records with optional status filter and filename search.",
)
def list_documents(
    status: str | None = Query(
        default=None,
        description="Filter by status: pending | processing | processed | failed",
    ),
    search: str | None = Query(
        default=None,
        description="Case-insensitive substring search against the original filename.",
    ),
    skip: int = Query(default=0, ge=0, description="Number of records to skip."),
    limit: int = Query(default=100, ge=1, le=500, description="Maximum records to return."),
    db: Session = Depends(get_db),
) -> DocumentListResponse:
    # Validate the status query parameter if provided
    valid_statuses = {"pending", "processing", "processed", "failed"}
    if status and status not in valid_statuses:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid status '{status}'. Must be one of: {sorted(valid_statuses)}",
        )

    total, docs = document_service.list_documents(
        db,
        status_filter=status,
        search=search,
        skip=skip,
        limit=limit,
    )
    return DocumentListResponse(
        total=total,
        items=[DocumentResponse.model_validate(d) for d in docs],
    )


@router.get(
    "/documents/{document_id}",
    response_model=DocumentResponse,
    summary="Get a single document",
    description="Returns the document record for the given UUID. Returns 404 if not found.",
)
def get_document(
    document_id: uuid.UUID,
    db: Session = Depends(get_db),
) -> DocumentResponse:
    doc = document_service.get_document(db, document_id)
    return DocumentResponse.model_validate(doc)


@router.patch(
    "/documents/{document_id}",
    response_model=DocumentResponse,
    summary="Update a document record",
    description=(
        "Partially updates a document record. "
        "Only the fields included in the request body are modified. "
        "Returns 404 if the document does not exist."
    ),
)
def update_document(
    document_id: uuid.UUID,
    payload: DocumentUpdate,
    db: Session = Depends(get_db),
) -> DocumentResponse:
    doc = document_service.update_document(db, document_id, payload)
    return DocumentResponse.model_validate(doc)
