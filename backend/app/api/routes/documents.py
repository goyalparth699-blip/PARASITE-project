"""
PARASITE Backend — Document API Routes
========================================
RESTful endpoints for document record management, file ingestion,
duplicate detection, log history, and storage management.

Routes:
  POST   /api/documents/upload       — upload file and trigger deterministic pipeline
  POST   /api/documents              — create a manual metadata record
  GET    /api/documents              — list records (with filtering and pagination)
  GET    /api/documents/{id}         — retrieve one record with full metadata and logs
  PATCH  /api/documents/{id}         — partial update
  GET    /api/documents/{id}/logs    — retrieve processing log audit trail
  GET    /api/documents/{id}/download — stream stored document binary
  GET    /api/watcher/status         — incoming folder watcher status
  POST   /api/watcher/start          — start folder watcher
  POST   /api/watcher/stop           — stop folder watcher
"""

import os
import uuid
from pathlib import Path

from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    Query,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.models.user import User
from app.api.auth_deps import get_current_user, get_current_user_or_query_token
from app.schemas.document import (
    DocumentCreate,
    DocumentListResponse,
    DocumentResponse,
    DocumentUpdate,
    DocumentUploadResponse,
)
from app.schemas.processing_log import ProcessingLogResponse
from app.services import (
    document_service,
    log_service,
    pipeline_service,
    storage_service,
    watcher_service,
)

router = APIRouter()

VALID_STATUSES = {
    "pending",
    "processing",
    "processed",
    "failed",
    "duplicate",
    "review_required",
}


@router.post(
    "/documents/upload",
    response_model=DocumentUploadResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload and process a document file",
    description=(
        "Uploads a binary document (PDF, PNG, JPG, TXT, DOCX), validates file security, "
        "calculates SHA-256 hash, performs content duplicate detection, renames deterministically, "
        "and organizes it into storage."
    ),
)
async def upload_document(
    file: UploadFile = File(..., description="Document file to ingest"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DocumentUploadResponse:
    if not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file must have a filename.",
        )

    file_bytes = await file.read()
    if len(file_bytes) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty (0 bytes).",
        )

    if len(file_bytes) > settings.max_upload_size_bytes:
        max_mb = settings.max_upload_size_bytes // (1024 * 1024)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File exceeds maximum allowed size of {max_mb} MB.",
        )

    doc, is_duplicate, duplicate_of_id = pipeline_service.process_uploaded_bytes(
        db=db,
        file_bytes=file_bytes,
        original_filename=file.filename,
        user_id=current_user.id,
    )

    msg = (
        f"Duplicate detected: Identical to existing document '{duplicate_of_id}'"
        if is_duplicate
        else "Document successfully validated and organized."
    )

    return DocumentUploadResponse(
        document=DocumentResponse.model_validate(doc),
        is_duplicate=is_duplicate,
        duplicate_of_id=duplicate_of_id,
        message=msg,
    )


@router.post(
    "/documents",
    response_model=DocumentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a document record",
    description="Creates a new document record with status='pending'.",
)
def create_document(
    payload: DocumentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DocumentResponse:
    doc = document_service.create_document(
        db, payload, user_id=current_user.id
    )
    return DocumentResponse.model_validate(doc)


@router.get(
    "/documents",
    response_model=DocumentListResponse,
    summary="List document records",
    description="Returns all document records with filtering, search, and dynamic sorting.",
)
def list_documents(
    status: str | None = Query(
        default=None,
        description="Filter by status: pending | processing | processed | failed | duplicate | review_required",
    ),
    document_type: str | None = Query(
        default=None,
        description="Filter by category: Invoices | Certificates | Reports | Applications | Identity | Other",
    ),
    file_type: str | None = Query(
        default=None,
        description="Filter by file type: pdf | docx | image | text",
    ),
    is_duplicate: bool | None = Query(
        default=None,
        description="Filter by duplicate status.",
    ),
    review_required: bool | None = Query(
        default=None,
        description="Filter by review required status.",
    ),
    date_range: str | None = Query(
        default=None,
        description="Filter by date range: today | 7d | 30d | all",
    ),
    search: str | None = Query(
        default=None,
        description="Case-insensitive substring search against filename, category, or extracted text.",
    ),
    sort_by: str = Query(
        default="created_at",
        description="Sort by: created_at | original_filename | document_type | file_size_bytes | status | updated_at | confidence_score",
    ),
    sort_order: str = Query(
        default="desc",
        description="Sort direction: asc | desc",
    ),
    skip: int = Query(default=0, ge=0, description="Number of records to skip."),
    limit: int = Query(default=100, ge=1, le=500, description="Maximum records to return."),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DocumentListResponse:
    if status and status not in VALID_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid status '{status}'. Must be one of: {sorted(VALID_STATUSES)}",
        )

    total, docs = document_service.list_documents(
        db,
        user_id=current_user.id,
        status_filter=status,
        document_type_filter=document_type,
        file_type_filter=file_type,
        is_duplicate_filter=is_duplicate,
        review_required_filter=review_required,
        date_range=date_range,
        search=search,
        sort_by=sort_by,
        sort_order=sort_order,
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
    description="Returns the document record for the given UUID including logs. Returns 404 if not found.",
)
def get_document(
    document_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DocumentResponse:
    doc = document_service.get_document(
        db, document_id, user_id=current_user.id if current_user else None
    )
    return DocumentResponse.model_validate(doc)


@router.patch(
    "/documents/{document_id}",
    response_model=DocumentResponse,
    summary="Update a document record",
    description="Partially updates a document record. Returns 404 if not found.",
)
def update_document(
    document_id: uuid.UUID,
    payload: DocumentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DocumentResponse:
    # Ensure ownership
    document_service.get_document(
        db, document_id, user_id=current_user.id if current_user else None
    )
    doc = document_service.update_document(db, document_id, payload)
    return DocumentResponse.model_validate(doc)


@router.get(
    "/documents/{document_id}/logs",
    response_model=list[ProcessingLogResponse],
    summary="Get document processing logs",
    description="Returns chronological audit log entries for a document.",
)
def get_document_logs(
    document_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[ProcessingLogResponse]:
    # Ensure document exists and user owns it
    document_service.get_document(
        db, document_id, user_id=current_user.id if current_user else None
    )
    logs = log_service.get_document_logs(db, document_id)
    return [ProcessingLogResponse.model_validate(l) for l in logs]


@router.get(
    "/logs",
    response_model=list[ProcessingLogResponse],
    summary="Get recent activity logs across user documents",
    description="Returns the latest processing logs for the activity log view.",
)
def get_recent_logs(
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[ProcessingLogResponse]:
    logs = log_service.get_recent_logs(
        db, limit=limit, user_id=current_user.id if current_user else None
    )
    return [ProcessingLogResponse.model_validate(l) for l in logs]


@router.get(
    "/documents/{document_id}/download",
    summary="Download stored document file",
    description="Streams the stored document file directly to the client with appropriate headers.",
)
def download_document(
    document_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user_or_query_token),
) -> FileResponse:
    doc = document_service.get_document(db, document_id, user_id=current_user.id)
    if not doc.file_path:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="This document record has no physical file stored on disk.",
        )

    root = storage_service.get_storage_root()
    # Resolve file path safely
    target_path = (root.parent / doc.file_path).resolve()

    if not target_path.exists() or not target_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Stored file could not be found on the server filesystem.",
        )

    # Prevent path traversal
    try:
        target_path.relative_to(root.parent)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access to path outside storage root is prohibited.",
        )

    return FileResponse(
        path=str(target_path),
        filename=doc.original_filename,
        media_type=doc.mime_type or "application/octet-stream",
    )


@router.get(
    "/documents/{document_id}/preview",
    summary="Preview stored document file inline",
    description="Streams the stored document file inline for embedded browser viewing (PDF/Image/Text).",
)
def preview_document(
    document_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user_or_query_token),
) -> FileResponse:
    doc = document_service.get_document(db, document_id, user_id=current_user.id)
    if not doc.file_path:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="This document record has no physical file stored on disk.",
        )

    root = storage_service.get_storage_root()
    target_path = (root.parent / doc.file_path).resolve()

    if not target_path.exists() or not target_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Stored file could not be found on the server filesystem.",
        )

    try:
        target_path.relative_to(root.parent)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access to path outside storage root is prohibited.",
        )

    media_type = doc.mime_type or "application/octet-stream"
    ext = target_path.suffix.lower()
    if ext == ".pdf":
        media_type = "application/pdf"
    elif ext in (".png", ".jpg", ".jpeg", ".webp", ".gif"):
        media_type = f"image/{ext.lstrip('.')}"
        if ext == ".jpg":
            media_type = "image/jpeg"
    elif ext == ".txt":
        media_type = "text/plain; charset=utf-8"

    return FileResponse(
        path=str(target_path),
        filename=doc.original_filename,
        media_type=media_type,
        content_disposition_type="inline",
    )


@router.post(
    "/documents/{document_id}/retry",
    response_model=DocumentResponse,
    summary="Retry processing for a document",
    description="Re-runs text extraction and AI classification on an existing document file.",
)
def retry_document_endpoint(
    document_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DocumentResponse:
    # Verify ownership first
    document_service.get_document(db, document_id, user_id=current_user.id)
    doc = pipeline_service.retry_document(db, document_id)
    return DocumentResponse.model_validate(doc)


@router.post(
    "/documents/{document_id}/approve",
    response_model=DocumentResponse,
    summary="Approve document after human review",
    description="Marks a review_required document as processed.",
)
def approve_document_endpoint(
    document_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DocumentResponse:
    # Verify ownership first
    document_service.get_document(db, document_id, user_id=current_user.id)
    doc = pipeline_service.approve_document(db, document_id)
    return DocumentResponse.model_validate(doc)


@router.get(
    "/documents/{document_id}/relationships",
    summary="Get relationships for a document",
    description="Returns discovered and explicit relationships linking this document to other user documents.",
)
def get_document_relationships(
    document_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict]:
    from app.services import relationship_service

    document_service.get_document(db, document_id, user_id=current_user.id)
    rels = relationship_service.get_relationships(db, current_user.id, document_id)
    serialized: list[dict] = []
    for rel in rels:
        related_doc = rel.get("related_document")
        serialized.append(
            {
                "id": str(rel["id"]),
                "document_a_id": str(rel["document_a_id"]),
                "document_b_id": str(rel["document_b_id"]),
                "relationship_type": rel["relationship_type"],
                "confidence": rel.get("confidence"),
                "created_at": rel["created_at"].isoformat() if rel.get("created_at") else None,
                "related_document": (
                    {
                        "id": str(related_doc["id"]),
                        "original_filename": related_doc["original_filename"],
                        "document_type": related_doc.get("document_type"),
                        "status": related_doc.get("status"),
                        "confidence_score": related_doc.get("confidence_score"),
                        "created_at": (
                            related_doc["created_at"].isoformat()
                            if related_doc.get("created_at")
                            else None
                        ),
                    }
                    if related_doc
                    else None
                ),
            }
        )
    return serialized



# ── Watcher Endpoints ───────────────────────────────────────────────────────


@router.get(
    "/watcher/status",
    summary="Get incoming folder watcher status",
    description="Returns whether the background folder watcher is active and its target directory.",
)
def get_watcher_status(
    current_user: User = Depends(get_current_user),
) -> dict[str, object]:
    root = storage_service.get_storage_root()
    return {
        "running": watcher_service.is_watcher_running(),
        "incoming_path": str(root / "incoming"),
    }


@router.post(
    "/watcher/start",
    summary="Start incoming folder watcher",
    description="Starts monitoring the storage/incoming folder for automated document intake.",
)
def start_watcher(
    current_user: User = Depends(get_current_user),
) -> dict[str, object]:
    active = watcher_service.start_watcher()
    root = storage_service.get_storage_root()
    return {
        "status": "started" if active else "already_running",
        "running": True,
        "incoming_path": str(root / "incoming"),
    }


@router.post(
    "/watcher/stop",
    summary="Stop incoming folder watcher",
    description="Stops the background folder watcher observer.",
)
def stop_watcher(
    current_user: User = Depends(get_current_user),
) -> dict[str, object]:
    watcher_service.stop_watcher()
    return {
        "status": "stopped",
        "running": False,
    }
