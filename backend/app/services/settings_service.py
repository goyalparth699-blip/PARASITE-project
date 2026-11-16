"""
PARASITE Backend — Settings Service Layer
==========================================
Manages loading, updating, and persisting user preferences in PostgreSQL.
"""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.user_setting import UserSetting
from app.schemas.user_setting import UserSettingsModel

SETTINGS_KEY = "user_preferences"


def get_user_settings(db: Session) -> UserSettingsModel:
    """Retrieve user settings from PostgreSQL with schema defaults fallback."""
    stmt = select(UserSetting).where(UserSetting.key == SETTINGS_KEY)
    record = db.execute(stmt).scalars().first()
    if record and record.value:
        try:
            return UserSettingsModel.model_validate(record.value)
        except Exception:
            pass
    return UserSettingsModel()


def update_user_settings(db: Session, payload: UserSettingsModel) -> UserSettingsModel:
    """Save or update user settings in PostgreSQL."""
    stmt = select(UserSetting).where(UserSetting.key == SETTINGS_KEY)
    record = db.execute(stmt).scalars().first()

    data_dict = payload.model_dump()
    if record is None:
        record = UserSetting(key=SETTINGS_KEY, value=data_dict)
        db.add(record)
    else:
        record.value = data_dict

    db.commit()
    db.refresh(record)
    return UserSettingsModel.model_validate(record.value)


def reset_user_settings(db: Session) -> UserSettingsModel:
    """Reset user settings to factory defaults."""
    default_model = UserSettingsModel()
    return update_user_settings(db, default_model)
