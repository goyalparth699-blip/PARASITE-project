from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.auth_deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.services import search_service

router = APIRouter(prefix="/api/search")


@router.get("")
async def search_documents(
    q: str = Query(...),
    limit: int = Query(10),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return search_service.semantic_search(db, user.id, q, limit)
