"""
PARASITE Backend — RAG Chat Service
=====================================
Manages document-grounded chat conversations and messages using
semantic chunk retrieval and local Ollama response generation.
"""

import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session, selectinload

from app.models.chat import ChatConversation, ChatMessage
from app.models.document import Document
from app.services import ai_service, embedding_service

SYSTEM_PROMPT = (
    "You are PARASITE Document Assistant. Answer based on the user's documents. "
    "Cite document names. If no relevant docs found, say so."
)
DEFAULT_TITLE = "New conversation"


def create_conversation(
    db: Session,
    user_id: uuid.UUID,
    title: str | None = None,
) -> ChatConversation:
    """Create a new chat conversation for the given user."""
    cleaned_title = (title or "").strip()[:255] or DEFAULT_TITLE
    conversation = ChatConversation(
        user_id=user_id,
        title=cleaned_title,
    )
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    return conversation


def list_conversations(
    db: Session,
    user_id: uuid.UUID,
    limit: int = 50,
) -> list[ChatConversation]:
    """List a user's conversations ordered by most recently updated."""
    stmt = (
        select(ChatConversation)
        .where(ChatConversation.user_id == user_id)
        .order_by(desc(ChatConversation.updated_at))
        .limit(limit)
    )
    return list(db.execute(stmt).scalars().all())


def get_conversation(
    db: Session,
    user_id: uuid.UUID,
    conv_id: uuid.UUID,
) -> ChatConversation | None:
    """Load a conversation with its messages after verifying user ownership."""
    stmt = (
        select(ChatConversation)
        .options(selectinload(ChatConversation.messages))
        .where(
            ChatConversation.id == conv_id,
            ChatConversation.user_id == user_id,
        )
    )
    return db.execute(stmt).scalars().first()


def delete_conversation(
    db: Session,
    user_id: uuid.UUID,
    conv_id: uuid.UUID,
) -> bool:
    """Delete a user-owned conversation. Returns True if deleted, False if not found."""
    stmt = select(ChatConversation).where(
        ChatConversation.id == conv_id,
        ChatConversation.user_id == user_id,
    )
    conversation = db.execute(stmt).scalars().first()
    if conversation is None:
        return False

    db.delete(conversation)
    db.commit()
    return True


def _normalize_chunks(
    db: Session,
    chunks: list[Any],
) -> list[dict[str, Any]]:
    """Normalize retrieved chunks (ORM objects, dicts, or tuples) and resolve filenames."""
    raw_items: list[dict[str, Any]] = []
    doc_ids_to_lookup: set[uuid.UUID] = set()

    for item in chunks or []:
        score = None
        chunk_obj = item
        if isinstance(item, tuple) and item:
            chunk_obj = item[0]
            if len(item) > 1:
                score = item[1]

        if isinstance(chunk_obj, dict):
            doc_id = chunk_obj.get("document_id")
            filename = chunk_obj.get("filename") or chunk_obj.get("original_filename")
            text = (
                chunk_obj.get("text")
                or chunk_obj.get("chunk_text")
                or chunk_obj.get("content")
                or ""
            )
            chunk_index = chunk_obj.get("chunk_index")
            page = chunk_obj.get("page")
            if score is None:
                score = chunk_obj.get("similarity_score", chunk_obj.get("score"))
        else:
            doc_id = getattr(chunk_obj, "document_id", None)
            filename = getattr(chunk_obj, "filename", None) or getattr(
                chunk_obj, "original_filename", None
            )
            text = getattr(chunk_obj, "text", "")
            chunk_index = getattr(chunk_obj, "chunk_index", None)
            page = getattr(chunk_obj, "page", None)

        parsed_doc_id = None
        if doc_id is not None:
            try:
                parsed_doc_id = (
                    doc_id if isinstance(doc_id, uuid.UUID) else uuid.UUID(str(doc_id))
                )
            except (ValueError, TypeError):
                parsed_doc_id = None

        if not filename and parsed_doc_id is not None:
            doc_ids_to_lookup.add(parsed_doc_id)

        raw_items.append(
            {
                "document_id": parsed_doc_id or doc_id,
                "filename": filename,
                "text": text or "",
                "chunk_index": chunk_index,
                "page": page,
                "score": score,
            }
        )

    filename_map: dict[uuid.UUID, str] = {}
    if doc_ids_to_lookup:
        docs_stmt = select(Document.id, Document.original_filename).where(
            Document.id.in_(doc_ids_to_lookup)
        )
        for doc_id, original_filename in db.execute(docs_stmt).all():
            filename_map[doc_id] = original_filename

    normalized: list[dict[str, Any]] = []
    for entry in raw_items:
        doc_id = entry["document_id"]
        if not entry["filename"] and isinstance(doc_id, uuid.UUID):
            entry["filename"] = filename_map.get(doc_id, "Unknown document")
        elif not entry["filename"]:
            entry["filename"] = "Unknown document"
        normalized.append(entry)

    return normalized


def _derive_title(message: str, max_length: int = 80) -> str:
    """Derive a clean conversation title from the first user message."""
    cleaned = " ".join(message.strip().split())
    if not cleaned:
        return DEFAULT_TITLE
    if len(cleaned) <= max_length:
        return cleaned
    return f"{cleaned[: max_length - 3].rstrip()}..."


def send_message(
    db: Session,
    conversation_id: uuid.UUID,
    user_id: uuid.UUID,
    user_message: str,
) -> ChatMessage:
    """
    Process a user message in a conversation using RAG:
    1. Verify conversation belongs to user
    2. Store user ChatMessage
    3. Search for relevant chunks via embedding_service
    4. Build context string with document filenames and chunk text
    5. Create system prompt
    6. Generate response via ai_service
    7. Build document_references list from chunks
    8. Store assistant ChatMessage with references and model_used
    9. Update conversation title from first message if still "New conversation"
    10. Return assistant message
    """
    # 1. Verify conversation belongs to user
    stmt = select(ChatConversation).where(
        ChatConversation.id == conversation_id,
        ChatConversation.user_id == user_id,
    )
    conversation = db.execute(stmt).scalars().first()
    if conversation is None:
        raise ValueError(f"Conversation '{conversation_id}' not found.")

    # 2. Store user ChatMessage
    user_msg = ChatMessage(
        conversation_id=conversation.id,
        role="user",
        content=user_message,
    )
    db.add(user_msg)
    db.flush()

    # 3. Search for relevant chunks
    raw_chunks = embedding_service.search_similar_chunks(
        db, user_id, user_message, limit=3
    )
    chunks = _normalize_chunks(db, raw_chunks)

    # 4. Build context from chunks (include document filenames and text)
    context_parts: list[str] = []
    for chunk in chunks:
        if chunk["text"].strip():
            header = f"Document: {chunk['filename']}"
            if chunk.get("page") is not None:
                header += f" (Page {chunk['page']})"
            context_parts.append(f"[{header}]\n{chunk['text'].strip()}")
    context = "\n\n".join(context_parts)

    # 5. Create system prompt
    system_prompt = SYSTEM_PROMPT

    # 6. Generate assistant response
    assistant_content = ai_service.generate_response(
        system_prompt, user_message, context
    )
    model_used = ai_service.get_model_for_tier("balanced")

    # 7. Build document_references list from chunks
    document_references: list[dict[str, Any]] = []
    for chunk in chunks:
        text = chunk["text"].strip()
        excerpt = text if len(text) <= 240 else f"{text[:237].rstrip()}..."
        ref: dict[str, Any] = {
            "document_id": (
                str(chunk["document_id"]) if chunk["document_id"] is not None else None
            ),
            "filename": chunk["filename"],
            "excerpt": excerpt,
        }
        if chunk.get("chunk_index") is not None:
            ref["chunk_index"] = chunk["chunk_index"]
        if chunk.get("page") is not None:
            ref["page"] = chunk["page"]
        if chunk.get("score") is not None:
            ref["score"] = float(chunk["score"])
            ref["similarity"] = float(chunk["score"])
        document_references.append(ref)

    # 8. Store assistant ChatMessage with references and model_used
    assistant_msg = ChatMessage(
        conversation_id=conversation.id,
        role="assistant",
        content=assistant_content,
        document_references=document_references,
        model_used=model_used,
    )
    db.add(assistant_msg)

    # 9. Update conversation title from first message if still "New conversation"
    if conversation.title == DEFAULT_TITLE:
        conversation.title = _derive_title(user_message)
    conversation.updated_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(assistant_msg)

    # 10. Return assistant message
    return assistant_msg
