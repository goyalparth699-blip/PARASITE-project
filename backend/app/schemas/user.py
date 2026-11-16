"""
PARASITE Backend — User & Authentication Schemas
=================================================
Pydantic v2 schemas for user registration, login, profile, and JWT tokens.
"""

import uuid
from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class UserRegister(BaseModel):
    """Schema for registering a new user."""

    email: str = Field(
        ...,
        min_length=3,
        max_length=255,
        description="User email address.",
        examples=["user@example.com"],
    )
    display_name: str = Field(
        ...,
        min_length=1,
        max_length=120,
        description="Display name of user.",
        examples=["Parth Goyal"],
    )
    password: str = Field(
        ...,
        min_length=6,
        max_length=128,
        description="Password (minimum 6 characters).",
    )


class UserLogin(BaseModel):
    """Schema for user login credentials."""

    email: str = Field(..., description="Registered email address.")
    password: str = Field(..., description="Account password.")


class UserResponse(BaseModel):
    """Safe user profile response (never exposes password_hash)."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    display_name: str
    is_active: bool
    created_at: datetime
    updated_at: datetime


class TokenResponse(BaseModel):
    """JWT access token response."""

    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class ChangePasswordRequest(BaseModel):
    """Schema for changing user password."""

    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=6, max_length=128)


class UserUpdateRequest(BaseModel):
    """Schema for updating user profile."""

    display_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
