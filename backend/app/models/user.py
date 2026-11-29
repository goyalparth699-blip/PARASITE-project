"""
PARASITE Backend — User ORM Model
===================================
SQLAlchemy 2.x model representing a registered user in PostgreSQL.
Maps to the `users` table.
"""

import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class User(Base):
    """User account model for authentication and access control."""

    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        doc="Stable UUID primary key for the user.",
    )

    email: Mapped[str] = mapped_column(
        String(255),
        unique=True,
        index=True,
        nullable=False,
        doc="User email address, used as login credential.",
    )

    display_name: Mapped[str] = mapped_column(
        String(120),
        nullable=False,
        doc="User display name for UI presentation.",
    )

    password_hash: Mapped[str] = mapped_column(
        String(255),
        nullable=True,
        doc="Secure bcrypt hash of the user password. Null for OAuth-only accounts.",
    )

    auth_provider: Mapped[str | None] = mapped_column(
        String(50),
        nullable=True,
        default=None,
        doc="OAuth provider: 'google', 'apple', or None for email/password.",
    )

    auth_provider_id: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
        default=None,
        doc="Unique identifier from the OAuth provider (sub claim).",
    )

    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False,
        doc="Whether this user account is active.",
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
        doc="UTC timestamp when the user registered.",
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
        doc="UTC timestamp when user record was last modified.",
    )
