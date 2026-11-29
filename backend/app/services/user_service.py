"""
PARASITE Service — User & Authentication Management
===================================================
Handles user lookup, registration, password hashing, credential verification,
profile updates, and demo account seeding.
"""

import uuid
import logging
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.models.user import User
from app.schemas.user import UserRegister
from app.core.security import hash_password, verify_password

logger = logging.getLogger(__name__)

# Default demo account details for seamless viva presentation
DEMO_USER_EMAIL = "parth@parasite.local"
DEMO_USER_NAME = "Parth Goyal"
DEMO_USER_PASSWORD = "password123"


def get_user_by_email(db: Session, email: str) -> User | None:
    """Retrieve an active user by case-insensitive email address."""
    clean_email = email.strip().lower()
    stmt = select(User).where(User.email == clean_email)
    return db.scalars(stmt).first()


def get_user_by_id(db: Session, user_id: uuid.UUID) -> User | None:
    """Retrieve a user by their UUID primary key."""
    return db.get(User, user_id)


def create_user(db: Session, payload: UserRegister) -> User:
    """
    Create a new user with hashed password.
    Raises ValueError if email is already registered.
    """
    clean_email = payload.email.strip().lower()
    if get_user_by_email(db, clean_email):
        raise ValueError(f"User with email '{clean_email}' already exists.")

    user = User(
        email=clean_email,
        display_name=payload.display_name.strip(),
        password_hash=hash_password(payload.password),
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    logger.info("Created new user: %s (%s)", user.email, user.id)
    return user


def authenticate_user(db: Session, email: str, password: str) -> User | None:
    """
    Verify user credentials. Returns the User instance if valid, or None.
    """
    user = get_user_by_email(db, email)
    if not user:
        return None
    if not user.is_active:
        return None
    if not user.password_hash:
        return None
    if not verify_password(password, user.password_hash):
        return None
    return user


def change_user_password(
    db: Session,
    user: User,
    current_password: str,
    new_password: str,
) -> tuple[bool, str]:
    """
    Change user password after verifying the current password.
    Returns (success: bool, message: str).
    """
    if not user.password_hash:
        return False, "Password changes are not available for OAuth-only accounts."

    if not verify_password(current_password, user.password_hash):
        return False, "Current password does not match our records."

    if len(new_password) < 6:
        return False, "New password must be at least 6 characters long."

    user.password_hash = hash_password(new_password)
    db.commit()
    db.refresh(user)
    logger.info("Password successfully changed for user: %s", user.email)
    return True, "Password updated successfully."


def update_user_profile(
    db: Session,
    user: User,
    display_name: str | None = None,
) -> User:
    """Update profile fields such as display_name."""
    if display_name is not None:
        user.display_name = display_name.strip()
    db.commit()
    db.refresh(user)
    return user


def seed_default_demo_user(db: Session) -> User:
    """
    Ensure the standard demo student account exists in the database.
    If already present, returns the existing user.
    """
    user = get_user_by_email(db, DEMO_USER_EMAIL)
    if user:
        return user

    logger.info("Seeding default viva demo user: %s", DEMO_USER_EMAIL)
    demo_user = User(
        email=DEMO_USER_EMAIL,
        display_name=DEMO_USER_NAME,
        password_hash=hash_password(DEMO_USER_PASSWORD),
        is_active=True,
    )
    db.add(demo_user)
    db.commit()
    db.refresh(demo_user)
    return demo_user
