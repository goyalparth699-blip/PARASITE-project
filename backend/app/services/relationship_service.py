"""
PARASITE Backend — Document Relationship Service Layer
======================================================
Manages explicit and auto-discovered relationships between documents
(e.g., same vendor, same person, related content).
"""

import uuid
from typing import Any

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.models.document import Document
from app.models.document_relationship import DocumentRelationship

_IGNORED_FIELD_VALUES = {"", "unknown", "none", "n/a", "null"}


def _normalize_field_value(value: Any) -> str | None:
    """Normalize a metadata field string for comparison, ignoring empty/placeholder values."""
    if value is None:
        return None
    normalized = str(value).strip().lower()
    if normalized in _IGNORED_FIELD_VALUES:
        return None
    return normalized


def _extract_fields(doc: Document) -> dict[str, Any]:
    """Safely return the `fields` dictionary from a document's extracted_metadata."""
    if not isinstance(doc.extracted_metadata, dict):
        return {}
    fields = doc.extracted_metadata.get("fields")
    return fields if isinstance(fields, dict) else {}


def _find_existing_relationship(
    db: Session,
    user_id: uuid.UUID,
    doc_a_id: uuid.UUID,
    doc_b_id: uuid.UUID,
    relationship_type: str,
) -> DocumentRelationship | None:
    """Return an existing relationship between two documents in either direction, if any."""
    stmt = select(DocumentRelationship).where(
        DocumentRelationship.user_id == user_id,
        DocumentRelationship.relationship_type == relationship_type,
        or_(
            and_(
                DocumentRelationship.document_a_id == doc_a_id,
                DocumentRelationship.document_b_id == doc_b_id,
            ),
            and_(
                DocumentRelationship.document_a_id == doc_b_id,
                DocumentRelationship.document_b_id == doc_a_id,
            ),
        ),
    )
    return db.execute(stmt).scalars().first()


def create_relationship(
    db: Session,
    user_id: uuid.UUID,
    doc_a_id: uuid.UUID,
    doc_b_id: uuid.UUID,
    relationship_type: str,
    confidence: float | None = None,
) -> DocumentRelationship:
    """Create (or return an existing) relationship link between two documents."""
    if doc_a_id == doc_b_id:
        raise ValueError("Cannot create a relationship between a document and itself.")

    existing = _find_existing_relationship(
        db, user_id, doc_a_id, doc_b_id, relationship_type
    )
    if existing is not None:
        return existing

    rel = DocumentRelationship(
        user_id=user_id,
        document_a_id=doc_a_id,
        document_b_id=doc_b_id,
        relationship_type=relationship_type,
        confidence=confidence,
    )
    db.add(rel)
    db.commit()
    db.refresh(rel)
    return rel


def get_relationships(
    db: Session,
    user_id: uuid.UUID,
    document_id: uuid.UUID,
) -> list[dict[str, Any]]:
    """Return all relationships where `document_id` is document A or B, with related doc info."""
    stmt = (
        select(DocumentRelationship)
        .where(
            DocumentRelationship.user_id == user_id,
            or_(
                DocumentRelationship.document_a_id == document_id,
                DocumentRelationship.document_b_id == document_id,
            ),
        )
        .order_by(DocumentRelationship.created_at.desc())
    )
    relationships = db.execute(stmt).scalars().all()
    if not relationships:
        return []

    related_ids = {
        rel.document_b_id if rel.document_a_id == document_id else rel.document_a_id
        for rel in relationships
    }
    docs_stmt = select(Document).where(
        Document.user_id == user_id,
        Document.id.in_(related_ids),
    )
    docs_by_id = {doc.id: doc for doc in db.execute(docs_stmt).scalars().all()}

    results: list[dict[str, Any]] = []
    for rel in relationships:
        related_id = (
            rel.document_b_id if rel.document_a_id == document_id else rel.document_a_id
        )
        related_doc = docs_by_id.get(related_id)
        results.append(
            {
                "id": rel.id,
                "user_id": rel.user_id,
                "document_a_id": rel.document_a_id,
                "document_b_id": rel.document_b_id,
                "relationship_type": rel.relationship_type,
                "confidence": rel.confidence,
                "created_at": rel.created_at,
                "related_document": (
                    {
                        "id": related_doc.id,
                        "original_filename": related_doc.original_filename,
                        "document_type": related_doc.document_type,
                        "status": related_doc.status,
                        "confidence_score": related_doc.confidence_score,
                        "created_at": related_doc.created_at,
                    }
                    if related_doc is not None
                    else None
                ),
            }
        )
    return results


def delete_relationship(
    db: Session,
    user_id: uuid.UUID,
    relationship_id: uuid.UUID,
) -> bool:
    """Delete a relationship owned by `user_id`. Returns True if deleted, False if not found."""
    stmt = select(DocumentRelationship).where(
        DocumentRelationship.id == relationship_id,
        DocumentRelationship.user_id == user_id,
    )
    rel = db.execute(stmt).scalars().first()
    if rel is None:
        return False

    db.delete(rel)
    db.commit()
    return True


def auto_discover_relationships(
    db: Session,
    user_id: uuid.UUID,
    document_id: uuid.UUID,
) -> list[DocumentRelationship]:
    """Discover and create relationships with documents sharing vendor_name or applicant_name."""
    target_stmt = select(Document).where(
        Document.id == document_id,
        Document.user_id == user_id,
    )
    target_doc = db.execute(target_stmt).scalars().first()
    if target_doc is None:
        return []

    target_fields = _extract_fields(target_doc)
    target_vendor = _normalize_field_value(target_fields.get("vendor_name"))
    target_applicant = _normalize_field_value(target_fields.get("applicant_name"))

    if target_vendor is None and target_applicant is None:
        return []

    candidates_stmt = select(Document).where(
        Document.user_id == user_id,
        Document.id != document_id,
        Document.extracted_metadata.isnot(None),
    )
    candidates = db.execute(candidates_stmt).scalars().all()

    created: list[DocumentRelationship] = []
    for candidate in candidates:
        candidate_fields = _extract_fields(candidate)

        if target_vendor is not None:
            candidate_vendor = _normalize_field_value(candidate_fields.get("vendor_name"))
            if candidate_vendor == target_vendor and _find_existing_relationship(
                db, user_id, document_id, candidate.id, "same_vendor"
            ) is None:
                created.append(
                    create_relationship(
                        db=db,
                        user_id=user_id,
                        doc_a_id=document_id,
                        doc_b_id=candidate.id,
                        relationship_type="same_vendor",
                        confidence=0.9,
                    )
                )

        if target_applicant is not None:
            candidate_applicant = _normalize_field_value(
                candidate_fields.get("applicant_name")
            )
            if candidate_applicant == target_applicant and _find_existing_relationship(
                db, user_id, document_id, candidate.id, "same_person"
            ) is None:
                created.append(
                    create_relationship(
                        db=db,
                        user_id=user_id,
                        doc_a_id=document_id,
                        doc_b_id=candidate.id,
                        relationship_type="same_person",
                        confidence=0.9,
                    )
                )

    return created
