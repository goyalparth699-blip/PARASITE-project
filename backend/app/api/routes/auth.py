"""
PARASITE API — Authentication & User Routes
===========================================
Endpoints for user registration, login, profile inspection, password updates,
and demo account seeding for viva presentations.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.user import User
from app.schemas.user import (
    UserRegister,
    UserLogin,
    UserResponse,
    TokenResponse,
    ChangePasswordRequest,
    UserUpdateRequest,
)
from app.services import user_service
from app.core.security import create_access_token
from app.api.auth_deps import get_current_user

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post(
    "/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new user account",
)
def register(payload: UserRegister, db: Session = Depends(get_db)) -> TokenResponse:
    """Register a new user, automatically issue a JWT session, and return user profile."""
    try:
        user = user_service.create_user(db, payload)
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        )

    token = create_access_token(
        subject=str(user.id),
        extra_claims={"email": user.email, "display_name": user.display_name},
    )
    return TokenResponse(
        access_token=token,
        token_type="bearer",
        user=UserResponse.model_validate(user),
    )


@router.post(
    "/login",
    response_model=TokenResponse,
    summary="Authenticate and receive access token",
)
def login(payload: UserLogin, db: Session = Depends(get_db)) -> TokenResponse:
    """Authenticate with email and password to receive a JWT session token."""
    user = user_service.authenticate_user(db, payload.email, payload.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = create_access_token(
        subject=str(user.id),
        extra_claims={"email": user.email, "display_name": user.display_name},
    )
    return TokenResponse(
        access_token=token,
        token_type="bearer",
        user=UserResponse.model_validate(user),
    )


@router.get(
    "/me",
    response_model=UserResponse,
    summary="Get current authenticated user profile",
)
def get_me(current_user: User = Depends(get_current_user)) -> UserResponse:
    """Return the profile of the currently logged-in user."""
    return UserResponse.model_validate(current_user)


@router.put(
    "/profile",
    response_model=UserResponse,
    summary="Update authenticated user profile",
)
def update_profile(
    payload: UserUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Update profile attributes such as display name."""
    updated_user = user_service.update_user_profile(
        db, current_user, display_name=payload.display_name
    )
    return UserResponse.model_validate(updated_user)


@router.post(
    "/change-password",
    summary="Change password for current user",
)
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """Verify current password and set a new password."""
    success, message = user_service.change_user_password(
        db,
        current_user,
        current_password=payload.current_password,
        new_password=payload.new_password,
    )
    if not success:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=message,
        )
    return {"message": message}


@router.post(
    "/seed-demo",
    response_model=UserResponse,
    summary="Seed default viva demonstration account",
)
def seed_demo_account(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Seed or return the default student demonstration user account.

    Requires authentication to prevent abuse.
    """
    demo_user = user_service.seed_default_demo_user(db)
    return UserResponse.model_validate(demo_user)
