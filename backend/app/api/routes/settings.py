"""
PARASITE Backend — User Settings API Routes
============================================
Endpoints for fetching and updating user-facing preferences.
"""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.user import User
from app.api.auth_deps import get_optional_current_user
from app.schemas.user_setting import UserSettingsModel
from app.services import settings_service

router = APIRouter(prefix="/settings", tags=["Settings"])


@router.get(
    "",
    response_model=UserSettingsModel,
    summary="Get user settings",
    description="Returns user interface, document viewing, and processing preferences.",
)
def get_settings(
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_current_user),
) -> UserSettingsModel:
    return settings_service.get_user_settings(
        db, user_id=current_user.id if current_user else None
    )


@router.put(
    "",
    response_model=UserSettingsModel,
    summary="Update user settings",
    description="Saves updated user preferences to PostgreSQL.",
)
def update_settings(
    payload: UserSettingsModel,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_current_user),
) -> UserSettingsModel:
    return settings_service.update_user_settings(
        db, payload, user_id=current_user.id if current_user else None
    )


@router.post(
    "/reset",
    response_model=UserSettingsModel,
    summary="Reset user settings",
    description="Resets all preferences to factory defaults.",
)
def reset_settings(
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_current_user),
) -> UserSettingsModel:
    return settings_service.reset_user_settings(
        db, user_id=current_user.id if current_user else None
    )
