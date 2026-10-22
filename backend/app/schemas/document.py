"""
PARASITE Backend — Pydantic Schemas for Document Records
=========================================================
Defines the request and response shapes used by the API layer.
Pydantic v2 with strict validation — no raw ORM objects escape the API boundary.

Schema hierarchy:
  DocumentBase         — shared read fields
    └── DocumentCreate — fields required to create a record (POST body)
    └── DocumentUpdate — fields that can be changed (PATCH body, all optional)
  DocumentResponse     — full record returned to the client
  DocumentListResponse — paginated/filtered list envelope
"""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

# ── Allowed status literals ────────────────────────────────────────────────

DocumentStatusLiteral = Literal["pending", "processing", "processed", "failed"]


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
    """Request body for POST /api/documents.

    Status is always initialised to 'pending' by the service layer;
    callers cannot set it at creation time.
    """


# ── Update (PATCH body) ────────────────────────────────────────────────────


class DocumentUpdate(BaseModel):
    """Request body for PATCH /api/documents/{id}.

    All fields are optional — only the provided fields are applied.
    """

    original_filename: str | None = Field(
        default=None,
        min_length=1,
        max_length=512,
        description="Updated filename.",
    )
    document_type: str | None = Field(
        default=None,
        max_length=128,
        description="Updated MIME type or category.",
    )
    file_size_bytes: int | None = Field(
        default=None,
        ge=0,
        description="Updated file size in bytes.",
    )
    status: DocumentStatusLiteral | None = Field(
        default=None,
        description="New processing status.",
    )
    error_detail: str | None = Field(
        default=None,
        description="Error description, used when transitioning to 'failed'.",
    )


# ── Response ───────────────────────────────────────────────────────────────


class DocumentResponse(DocumentBase):
    """Full document record returned by the API.

    model_config = from_attributes allows Pydantic to read from ORM instances.
    """

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID = Field(description="Stable UUID identifying this document.")
    status: DocumentStatusLiteral = Field(description="Current processing status.")
    error_detail: str | None = Field(default=None, description="Error detail if failed.")
    created_at: datetime = Field(description="UTC timestamp of record creation.")
    updated_at: datetime = Field(description="UTC timestamp of last modification.")


# ── List envelope ──────────────────────────────────────────────────────────


class DocumentListResponse(BaseModel):
    """Envelope for list endpoints, carrying total count alongside items."""

    total: int = Field(description="Total number of documents matching the query.")
    items: list[DocumentResponse] = Field(description="Page of document records.")
