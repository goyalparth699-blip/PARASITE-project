"""
PARASITE Backend — Document Comparisons API Routes
==================================================
Endpoints for comparing two documents, listing comparison history,
and retrieving individual comparison results.
"""

import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.auth_deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.services import comparison_service

router = APIRouter(prefix="/api/comparisons")


class CompareRequest(BaseModel):
    document_a_id: str
    document_b_id: str


def _serialize_comparison(comp) -> dict:
    """Serialize a DocumentComparison ORM instance to a JSON-safe dict."""
    return {
        "id": str(comp.id),
        "user_id": str(comp.user_id),
        "document_a_id": str(comp.document_a_id),
        "document_b_id": str(comp.document_b_id),
        "result": comp.result,
        "model_used": comp.model_used,
        "created_at": comp.created_at.isoformat() if comp.created_at else None,
    }


@router.post("", summary="Compare two documents")
def compare_documents(
    payload: CompareRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Compare two documents owned by the current user and persist the result."""
    comparison = comparison_service.compare_documents(
        db=db,
        user_id=current_user.id,
        doc_a_id=payload.document_a_id,
        doc_b_id=payload.document_b_id,
    )
    return _serialize_comparison(comparison)


@router.get("", summary="List document comparisons")
def list_comparisons(
    limit: int = 20,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict]:
    """List recent document comparisons for the current user."""
    comparisons = comparison_service.list_comparisons(
        db=db,
        user_id=current_user.id,
        limit=limit,
    )
    return [_serialize_comparison(c) for c in comparisons]


@router.get("/{comparison_id}", summary="Get a document comparison")
def get_comparison(
    comparison_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Retrieve a single document comparison by ID (404 if not found)."""
    comparison = comparison_service.get_comparison(
        db=db,
        user_id=current_user.id,
        comparison_id=comparison_id,
    )
    if comparison is None:
        raise HTTPException(status_code=404, detail="Comparison not found.")
    return _serialize_comparison(comparison)
