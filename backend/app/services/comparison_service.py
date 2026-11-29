"""
PARASITE Backend — Document Comparison Service Layer
=====================================================
Compares two documents owned by a user across extracted metadata fields and
extracted text similarity, with optional AI-generated summary persistence.
"""

import difflib
import logging
import uuid
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.document import Document
from app.models.document_comparison import DocumentComparison
from app.services import ai_service

logger = logging.getLogger("parasite.comparison")

_COMPARISON_SYSTEM_PROMPT = (
    "You are the PARASITE Document Comparison Engine. "
    "Given two documents' types, metadata differences, text similarity score, "
    "and text excerpts, write a concise 2-4 sentence summary highlighting the "
    "key differences and similarities. Respond with plain text only."
)

_AI_UNAVAILABLE_PREFIXES = (
    "AI service is temporarily unavailable",
    "Unable to generate a response",
    "AI service connection timed out",
    "An unexpected error occurred",
)


def _to_uuid(value: uuid.UUID | str, label: str = "ID") -> uuid.UUID:
    """Convert a UUID or string into a uuid.UUID, raising 400 on invalid input."""
    if isinstance(value, uuid.UUID):
        return value
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid {label}: '{value}'.",
        ) from exc


def _load_user_document(db: Session, user_id: uuid.UUID, doc_id: uuid.UUID) -> Document:
    """Load a document by ID and verify it belongs to the given user."""
    stmt = select(Document).where(Document.id == doc_id, Document.user_id == user_id)
    doc = db.execute(stmt).scalars().first()
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document '{doc_id}' not found.",
        )
    return doc


def _flatten_doc_fields(doc: Document) -> dict[str, Any]:
    """Extract comparable structured fields and key attributes from a document."""
    flat: dict[str, Any] = {
        "document_type": doc.document_type,
        "status": doc.status,
        "confidence_score": doc.confidence_score,
    }
    meta = doc.extracted_metadata if isinstance(doc.extracted_metadata, dict) else {}
    if meta.get("summary"):
        flat["summary"] = meta.get("summary")
    fields = meta.get("fields")
    if isinstance(fields, dict):
        for k, v in fields.items():
            flat[str(k)] = v
    else:
        for k, v in meta.items():
            if k not in ("classification_source", "extraction_method", "validation_errors", "tags"):
                flat[str(k)] = v
    return flat


def _compute_field_diffs(
    doc_a: Document,
    doc_b: Document,
) -> dict[str, dict[str, Any]]:
    """Compute per-field differences between two documents as {field: {'a': val_a, 'b': val_b}}."""
    dict_a = _flatten_doc_fields(doc_a)
    dict_b = _flatten_doc_fields(doc_b)

    diffs: dict[str, dict[str, Any]] = {}
    for key in sorted(set(dict_a.keys()) | set(dict_b.keys())):
        diffs[key] = {
            "a": dict_a.get(key),
            "b": dict_b.get(key),
        }

    return diffs


def _compute_similarity_score(text_a: str | None, text_b: str | None) -> float:
    """Compute normalized text similarity in [0.0, 1.0] using difflib.SequenceMatcher."""
    normalized_a = text_a or ""
    normalized_b = text_b or ""
    ratio = difflib.SequenceMatcher(None, normalized_a, normalized_b).ratio()
    return round(ratio, 4)


def _build_deterministic_summary(
    doc_a: Document,
    doc_b: Document,
    field_diffs: dict[str, dict[str, Any]],
    similarity_score: float,
) -> str:
    """Generate a fallback comparison summary without requiring an LLM call."""
    pct = round(similarity_score * 100, 1)
    changed = [k for k, v in field_diffs.items() if v.get("a") != v.get("b")]
    if not changed:
        diff_desc = "No metadata field differences were detected."
    else:
        changed_fields = ", ".join(changed[:5])
        suffix = "..." if len(changed) > 5 else ""
        diff_desc = (
            f"Found {len(changed)} differing field(s) "
            f"({changed_fields}{suffix})."
        )
    return (
        f"Compared '{doc_a.original_filename}' and '{doc_b.original_filename}': "
        f"text similarity is {pct}%. {diff_desc}"
    )


def _generate_ai_summary(
    doc_a: Document,
    doc_b: Document,
    field_diffs: dict[str, dict[str, Any]],
    similarity_score: float,
) -> tuple[str | None, str | None]:
    """Optionally generate a natural-language comparison summary via ai_service."""
    if ai_service._is_in_cooldown():
        return None, None

    tier = "balanced"
    model_name = ai_service.get_model_for_tier(tier)

    excerpt_a = (doc_a.extracted_text or "")[:1500].strip()
    excerpt_b = (doc_b.extracted_text or "")[:1500].strip()

    user_message = (
        f"Document A: {doc_a.original_filename} (type: {doc_a.document_type or 'Unknown'})\n"
        f"Document B: {doc_b.original_filename} (type: {doc_b.document_type or 'Unknown'})\n"
        f"Text Similarity Score: {similarity_score:.4f}\n"
        f"Metadata Diffs: {field_diffs}\n\n"
        f"Document A Excerpt:\n{excerpt_a or '[no text]'}\n\n"
        f"Document B Excerpt:\n{excerpt_b or '[no text]'}"
    )

    try:
        response = ai_service.generate_response(
            system_prompt=_COMPARISON_SYSTEM_PROMPT,
            user_message=user_message,
            tier=tier,
            model=model_name,
            max_tokens=300,
        )
    except Exception as exc:
        logger.warning("AI comparison summary failed: %s", exc)
        return None, None

    cleaned = (response or "").strip()
    if not cleaned or cleaned.startswith(_AI_UNAVAILABLE_PREFIXES):
        return None, None

    return cleaned, model_name


def compare_documents(
    db: Session,
    user_id: uuid.UUID | str,
    doc_a_id: uuid.UUID | str,
    doc_b_id: uuid.UUID | str,
    use_ai: bool = True,
) -> DocumentComparison:
    """Compare two user-owned documents, persist the result, and return DocumentComparison."""
    user_uuid = _to_uuid(user_id, label="user_id")
    doc_a_uuid = _to_uuid(doc_a_id, label="doc_a_id")
    doc_b_uuid = _to_uuid(doc_b_id, label="doc_b_id")

    doc_a = _load_user_document(db, user_uuid, doc_a_uuid)
    doc_b = _load_user_document(db, user_uuid, doc_b_uuid)

    field_diffs = _compute_field_diffs(doc_a, doc_b)
    similarity_score = _compute_similarity_score(doc_a.extracted_text, doc_b.extracted_text)

    ai_summary: str | None = None
    model_used: str | None = None
    if use_ai:
        ai_summary, model_used = _generate_ai_summary(
            doc_a, doc_b, field_diffs, similarity_score
        )

    summary = ai_summary or _build_deterministic_summary(
        doc_a, doc_b, field_diffs, similarity_score
    )

    comparison = DocumentComparison(
        user_id=user_uuid,
        document_a_id=doc_a.id,
        document_b_id=doc_b.id,
        result={
            "field_diffs": field_diffs,
            "similarity_score": similarity_score,
            "summary": summary,
        },
        model_used=model_used,
    )
    db.add(comparison)
    db.commit()
    db.refresh(comparison)
    return comparison


def get_comparison(
    db: Session,
    user_id: uuid.UUID | str,
    comparison_id: uuid.UUID | str,
) -> DocumentComparison | None:
    """Retrieve a single DocumentComparison owned by the given user, or None."""
    user_uuid = _to_uuid(user_id, label="user_id")
    comp_uuid = _to_uuid(comparison_id, label="comparison_id")

    stmt = select(DocumentComparison).where(
        DocumentComparison.id == comp_uuid,
        DocumentComparison.user_id == user_uuid,
    )
    return db.execute(stmt).scalars().first()


def list_comparisons(
    db: Session,
    user_id: uuid.UUID | str,
    limit: int = 20,
) -> list[DocumentComparison]:
    """List recent DocumentComparison records for the given user."""
    user_uuid = _to_uuid(user_id, label="user_id")

    stmt = (
        select(DocumentComparison)
        .where(DocumentComparison.user_id == user_uuid)
        .order_by(DocumentComparison.created_at.desc())
        .limit(limit)
    )
    return list(db.execute(stmt).scalars().all())
