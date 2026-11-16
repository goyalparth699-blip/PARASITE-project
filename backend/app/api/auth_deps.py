"""
PARASITE API — Authentication Dependencies
==========================================
Provides FastAPI dependencies for extracting, validating, and injecting the
current authenticated user into protected route handlers.
"""

import uuid
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.user import User
from app.services.user_service import get_user_by_id
from app.core.security import decode_access_token

# auto_error=False allows us to implement both optional and strictly required auth
http_bearer = HTTPBearer(auto_error=False)


def get_optional_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(http_bearer),
    db: Session = Depends(get_db),
) -> User | None:
    """
    Extract and verify JWT bearer token if present.
    Returns the User if valid, or None if token is absent, malformed, or expired.
    Does NOT raise an HTTP 401 error.
    """
    if not credentials or not credentials.credentials:
        return None

    token = credentials.credentials
    payload = decode_access_token(token)
    if not payload:
        return None

    user_id_str = payload.get("sub")
    if not user_id_str:
        return None

    try:
        user_uuid = uuid.UUID(user_id_str)
    except (ValueError, TypeError):
        return None

    user = get_user_by_id(db, user_uuid)
    if not user or not user.is_active:
        return None

    return user


def get_current_user(
    user: User | None = Depends(get_optional_current_user),
) -> User:
    """
    Strict authentication dependency.
    Raises HTTP 401 Unauthorized if the request lacks a valid JWT bearer token.
    """
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please log in.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user
