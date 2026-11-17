"""
PARASITE Backend — Settings Service Layer
==========================================
Manages loading, updating, and persisting user preferences in PostgreSQL.
"""

import uuid
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.user_setting import UserSetting
from app.schemas.user_setting import UserSettingsModel

SETTINGS_KEY = "user_preferences"


def _get_key(user_id: uuid.UUID | None) -> str:
    return f"user_preferences_{user_id}" if user_id else SETTINGS_KEY


def get_user_settings(
    db: Session,
    user_id: uuid.UUID | None = None,
) -> UserSettingsModel:
    """Retrieve user settings from PostgreSQL with schema defaults fallback."""
    key = _get_key(user_id)
    stmt = select(UserSetting).where(UserSetting.key == key)
    record = db.execute(stmt).scalars().first()
    if record and record.value:
        try:
            return UserSettingsModel.model_validate(record.value)
        except Exception:
            pass
    return UserSettingsModel()


def update_user_settings(
    db: Session,
    payload: UserSettingsModel,
    user_id: uuid.UUID | None = None,
) -> UserSettingsModel:
    """Save or update user settings in PostgreSQL."""
    key = _get_key(user_id)
    stmt = select(UserSetting).where(UserSetting.key == key)
    record = db.execute(stmt).scalars().first()

    data_dict = payload.model_dump()
    if record is None:
        record = UserSetting(key=key, value=data_dict)
        db.add(record)
    else:
        record.value = data_dict

    db.commit()
    db.refresh(record)
    return UserSettingsModel.model_validate(record.value)


def reset_user_settings(
    db: Session,
    user_id: uuid.UUID | None = None,
) -> UserSettingsModel:
    """Reset user settings to factory defaults."""
    default_model = UserSettingsModel()
    return update_user_settings(db, default_model, user_id=user_id)
