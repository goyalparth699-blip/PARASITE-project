"""
PARASITE Backend — Pydantic Schemas for Document Records
=========================================================
Defines the request and response shapes used by the API layer.
Pydantic v2 with strict validation — no raw ORM objects escape the API boundary.
"""

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.processing_log import ProcessingLogResponse

# ── Allowed status literals ────────────────────────────────────────────────

DocumentStatusLiteral = Literal[
    "pending",
    "processing",
    "processed",
    "failed",
    "duplicate",
    "review_required",
]


# ── Base ───────────────────────────────────────────────────────────────────


class DocumentBase(BaseModel):
    """Fields shared across create/read schemas."""

    original_filename: str = Field(
        ...,
        min_length=1,
        max_length=512,
        description="Original name of the document file.",
        examples=["invoice_2024_q4.pdf"],
    )
    document_type: str | None = Field(
        default=None,
        max_length=128,
        description="MIME type or user-defined category, e.g. 'application/pdf'.",
        examples=["application/pdf"],
    )
    file_size_bytes: int | None = Field(
        default=None,
        ge=0,
        description="File size in bytes. Omit when the file has not been ingested.",
        examples=[204800],
    )


# ── Create (POST body) ─────────────────────────────────────────────────────


class DocumentCreate(DocumentBase):
    """Request body for POST /api/documents."""

    stored_filename: str | None = Field(default=None, max_length=512)
    file_path: str | None = Field(default=None, max_length=1024)
    mime_type: str | None = Field(default=None, max_length=128)
    sha256_hash: str | None = Field(default=None, max_length=64)


# ── Update (PATCH body) ────────────────────────────────────────────────────


class DocumentUpdate(BaseModel):
    """Request body for PATCH /api/documents/{id}. All fields optional."""

    original_filename: str | None = Field(
        default=None,
        min_length=1,
        max_length=512,
        description="Updated filename.",
    )
    stored_filename: str | None = Field(default=None, max_length=512)
    file_path: str | None = Field(default=None, max_length=1024)
    document_type: str | None = Field(
        default=None,
        max_length=128,
        description="Updated MIME type or category.",
    )
    mime_type: str | None = Field(default=None, max_length=128)
    file_size_bytes: int | None = Field(
        default=None,
        ge=0,
        description="Updated file size in bytes.",
    )
    sha256_hash: str | None = Field(default=None, max_length=64)
    status: DocumentStatusLiteral | None = Field(
        default=None,
        description="New processing status.",
    )
    error_detail: str | None = Field(
        default=None,
        description="Error description, used when transitioning to 'failed' or 'review_required'.",
    )
    extracted_text: str | None = Field(default=None, description="Extracted plain/OCR text.")
    extracted_metadata: dict[str, Any] | None = Field(default=None, description="Structured fields.")
    confidence_score: float | None = Field(default=None, ge=0.0, le=1.0)


# ── Response ───────────────────────────────────────────────────────────────


class DocumentResponse(DocumentBase):
    """Full document record returned by the API."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID = Field(description="Stable UUID identifying this document.")
    stored_filename: str | None = Field(default=None, description="Deterministic organized filename.")
    file_path: str | None = Field(default=None, description="Stored path on server.")
    mime_type: str | None = Field(default=None, description="Detected MIME type.")
    sha256_hash: str | None = Field(default=None, description="SHA-256 content checksum.")
    status: DocumentStatusLiteral = Field(description="Current processing status.")
    error_detail: str | None = Field(default=None, description="Error detail if failed.")
    extracted_text: str | None = Field(default=None, description="Extracted or OCR text content.")
    extracted_metadata: dict[str, Any] | None = Field(default=None, description="Structured metadata extracted by AI.")
    confidence_score: float | None = Field(default=None, description="Extraction confidence score.")
    user_id: uuid.UUID | None = Field(default=None, description="Owning user UUID if authenticated.")
    created_at: datetime = Field(description="UTC timestamp of record creation.")
    updated_at: datetime = Field(description="UTC timestamp of last modification.")
    logs: list[ProcessingLogResponse] = Field(default_factory=list, description="Processing log history.")


# ── Upload Response ────────────────────────────────────────────────────────


class DocumentUploadResponse(BaseModel):
    """Response returned upon uploading or processing a document."""

    document: DocumentResponse = Field(description="Created or existing document record.")
    is_duplicate: bool = Field(description="Whether this document was recognized as a content duplicate.")
    duplicate_of_id: uuid.UUID | None = Field(default=None, description="Original document UUID if duplicate.")
    message: str = Field(description="Human-readable result summary.")


# ── List envelope ──────────────────────────────────────────────────────────


class DocumentListResponse(BaseModel):
    """Envelope for list endpoints, carrying total count alongside items."""

    total: int = Field(description="Total number of documents matching the query.")
    items: list[DocumentResponse] = Field(description="Page of document records.")
