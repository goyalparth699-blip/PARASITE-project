"""
PARASITE Backend — Embedding & Vector Search Service
=====================================================
Chunks document text, generates vector embeddings via Ollama, stores them in
PostgreSQL (pgvector), and performs cosine similarity search per user.
"""

import logging
import uuid

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.models.document_chunk import DocumentChunk
from app.services.ai_service import get_embeddings

logger = logging.getLogger("parasite.embedding")


def chunk_text(text: str, chunk_size: int = 512, overlap: int = 64) -> list[str]:
    """Split text into overlapping character chunks."""
    if not text or not text.strip():
        return []
    if chunk_size <= 0:
        raise ValueError("chunk_size must be a positive integer.")

    cleaned = text.strip()
    safe_overlap = max(0, min(overlap, chunk_size - 1))
    step = max(1, chunk_size - safe_overlap)

    chunks: list[str] = []
    start = 0
    length = len(cleaned)

    while start < length:
        end = start + chunk_size
        chunk = cleaned[start:end].strip()
        if chunk:
            chunks.append(chunk)
        if end >= length:
            break
        start += step

    return chunks


def embed_document(
    db: Session,
    document_id: uuid.UUID,
    user_id: uuid.UUID,
    text: str,
) -> int:
    """
    Delete existing chunks for a document, chunk the text, generate embeddings,
    and persist DocumentChunk records. Returns the number of stored chunks, or 0 on failure.
    """
    try:
        db.query(DocumentChunk).filter(
            DocumentChunk.document_id == document_id
        ).delete(synchronize_session=False)

        chunks = chunk_text(text)
        if not chunks:
            db.commit()
            return 0

        embeddings = get_embeddings(chunks)
        if not embeddings or len(embeddings) != len(chunks):
            logger.warning(
                "Embedding generation failed or count mismatch for document %s "
                "(chunks=%d, embeddings=%d).",
                document_id,
                len(chunks),
                len(embeddings) if embeddings else 0,
            )
            db.rollback()
            return 0

        records = [
            DocumentChunk(
                document_id=document_id,
                user_id=user_id,
                chunk_index=idx,
                text=chunk,
                embedding=embedding,
            )
            for idx, (chunk, embedding) in enumerate(zip(chunks, embeddings))
        ]
        db.add_all(records)
        db.commit()
        return len(records)
    except Exception as exc:
        logger.error("Failed to embed document %s: %s", document_id, exc)
        db.rollback()
        return 0


def search_similar_chunks(
    db: Session,
    user_id: uuid.UUID,
    query: str,
    limit: int = 5,
) -> list[dict]:
    """
    Generate an embedding for the query and search similar document chunks
    for the given user using pgvector cosine distance.
    """
    if not query or not query.strip() or limit <= 0:
        return []

    try:
        embeddings = get_embeddings([query])
        if not embeddings or not embeddings[0]:
            return []

        query_vec = f"[{','.join(str(float(v)) for v in embeddings[0])}]"
        stmt = text(
            "SELECT id, document_id, text, 1 - (embedding <=> :query_vec) as similarity "
            "FROM document_chunks "
            "WHERE user_id = :uid "
            "ORDER BY embedding <=> :query_vec "
            "LIMIT :lim"
        )
        rows = db.execute(
            stmt,
            {
                "query_vec": query_vec,
                "uid": user_id,
                "lim": limit,
            },
        ).mappings().all()

        return [
            {
                "document_id": row["document_id"],
                "chunk_text": row["text"],
                "similarity_score": (
                    float(row["similarity"]) if row["similarity"] is not None else 0.0
                ),
            }
            for row in rows
        ]
    except Exception as exc:
        logger.error("Similarity search failed for user %s: %s", user_id, exc)
        return []
