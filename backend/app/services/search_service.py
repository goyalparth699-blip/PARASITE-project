"""
PARASITE Backend — Semantic Search Service Layer
=================================================
Provides document-level semantic search by querying vector-similar chunks,
grouping results by document, and enriching them with Document metadata.
"""

import logging
import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.document import Document
from app.services.embedding_service import search_similar_chunks

logger = logging.getLogger(__name__)


def _extract_chunk_fields(item: Any) -> tuple[Any, str, float]:
    """Normalize chunk results returned as dicts, tuples, or ORM objects."""
    if isinstance(item, dict):
        doc_id = item.get("document_id")
        text = item.get("text") or item.get("chunk_text") or item.get("content") or ""
        score = item.get("similarity_score")
        if score is None:
            score = item.get("similarity", item.get("score", 0.0))
        return doc_id, str(text), float(score or 0.0)

    if isinstance(item, tuple) and len(item) >= 2:
        chunk, score = item[0], item[1]
        doc_id = getattr(chunk, "document_id", None)
        text = getattr(chunk, "text", "") or ""
        return doc_id, str(text), float(score or 0.0)

    doc_id = getattr(item, "document_id", None)
    text = getattr(item, "text", "") or ""
    score = getattr(
        item,
        "similarity_score",
        getattr(item, "similarity", getattr(item, "score", 0.0)),
    )
    return doc_id, str(text), float(score or 0.0)


def semantic_search(db: Session, user_id: uuid.UUID, query: str, limit: int = 10) -> list[dict]:
    """Run semantic search across a user's document chunks and return document-level hits.

    Calls ``search_similar_chunks``, groups chunk matches by ``document_id`` keeping
    the highest-scoring chunk as the document excerpt, loads corresponding
    ``Document`` records, and returns them sorted by ``similarity_score`` descending.
    Returns an empty list on error.
    """
    if not query or not query.strip() or limit <= 0:
        return []

    try:
        chunks = search_similar_chunks(db, user_id, query, limit=max(limit * 3, limit))
        if not chunks:
            return []

        best_by_doc: dict[uuid.UUID, tuple[str, float]] = {}
        for item in chunks:
            raw_doc_id, text, score = _extract_chunk_fields(item)
            if raw_doc_id is None:
                continue
            doc_id = raw_doc_id if isinstance(raw_doc_id, uuid.UUID) else uuid.UUID(str(raw_doc_id))
            existing = best_by_doc.get(doc_id)
            if existing is None or score > existing[1]:
                best_by_doc[doc_id] = (text, score)

        if not best_by_doc:
            return []

        stmt = select(Document).where(Document.id.in_(list(best_by_doc.keys())))
        documents = db.execute(stmt).scalars().all()
        docs_by_id = {
            doc.id: doc
            for doc in documents
            if doc.user_id == user_id
        }

        results: list[dict] = []
        for doc_id, (excerpt, score) in best_by_doc.items():
            doc = docs_by_id.get(doc_id)
            if doc is None:
                continue
            results.append(
                {
                    "document_id": str(doc.id),
                    "original_filename": doc.original_filename,
                    "document_type": doc.document_type,
                    "excerpt": excerpt,
                    "similarity_score": round(score, 4),
                }
            )

        results.sort(key=lambda item: item["similarity_score"], reverse=True)
        return results[:limit]
    except Exception:
        logger.exception("Semantic search failed for user_id=%s", user_id)
        return []
