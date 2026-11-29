"""
PARASITE Backend — Chat / Document Assistant API Routes
========================================================
RESTful endpoints for managing RAG-powered document chat conversations
and sending messages grounded in the user's documents.
"""

from typing import Optional
import uuid

from fastapi import APIRouter, Body, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.auth_deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.services import chat_service

router = APIRouter(prefix="/api/chat")


class CreateConversationRequest(BaseModel):
    """Optional request payload for creating a chat conversation."""

    title: Optional[str] = None


class SendMessageRequest(BaseModel):
    """Request payload for sending a chat message."""

    message: str


def _serialize_message(msg) -> dict:
    """Convert a ChatMessage ORM instance into a JSON-serializable dict."""
    return {
        "id": str(msg.id),
        "conversation_id": str(msg.conversation_id),
        "role": msg.role,
        "content": msg.content,
        "document_references": msg.document_references,
        "model_used": msg.model_used,
        "created_at": msg.created_at.isoformat() if msg.created_at else None,
    }


def _serialize_conversation(conv, include_messages: bool = False) -> dict:
    """Convert a ChatConversation ORM instance into a JSON-serializable dict."""
    data = {
        "id": str(conv.id),
        "user_id": str(conv.user_id),
        "title": conv.title,
        "created_at": conv.created_at.isoformat() if conv.created_at else None,
        "updated_at": conv.updated_at.isoformat() if conv.updated_at else None,
    }
    if include_messages:
        data["messages"] = [_serialize_message(m) for m in conv.messages]
    return data


@router.get("/conversations")
def list_conversations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict]:
    """List all chat conversations owned by the current user."""
    conversations = chat_service.list_conversations(db, current_user.id)
    return [_serialize_conversation(conv) for conv in conversations]


@router.post("/conversations")
def create_conversation(
    payload: Optional[CreateConversationRequest] = Body(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Create a new chat conversation for the current user."""
    conv = chat_service.create_conversation(
        db,
        current_user.id,
        title=payload.title if payload else None,
    )
    return _serialize_conversation(conv)


@router.get("/conversations/{conv_id}")
def get_conversation(
    conv_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Get a single conversation with all of its messages."""
    conv = chat_service.get_conversation(db, current_user.id, conv_id)
    if conv is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return _serialize_conversation(conv, include_messages=True)


@router.delete("/conversations/{conv_id}")
def delete_conversation(
    conv_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Delete a conversation owned by the current user."""
    deleted = chat_service.delete_conversation(db, current_user.id, conv_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return {"status": "deleted", "id": str(conv_id)}


@router.post("/conversations/{conv_id}/messages")
def send_message(
    conv_id: uuid.UUID,
    payload: SendMessageRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Send a user message to a conversation and return the assistant response."""
    try:
        assistant_msg = chat_service.send_message(
            db, conv_id, current_user.id, payload.message
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return _serialize_message(assistant_msg)
