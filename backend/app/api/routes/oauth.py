"""
PARASITE API — OAuth / Social Sign-In Routes
=============================================
Endpoints for Google and Apple OAuth authentication.
When credentials are configured, these provide real OAuth flows.
When not configured, they return informative errors.
"""

import secrets
import time
from urllib.parse import urlencode

import httpx
import jwt as pyjwt
from fastapi import APIRouter, Depends, HTTPException, status, Request
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import create_access_token
from app.db.session import get_db
from app.models.user import User
from app.schemas.user import TokenResponse, UserResponse

router = APIRouter(prefix="/auth", tags=["OAuth"])

# In-memory CSRF state store (maps state -> expiry timestamp).
_OAUTH_STATE_TTL_SECONDS = 600
_oauth_states: dict[str, float] = {}


def _create_oauth_state() -> str:
    now = time.time()
    expired = [k for k, exp in _oauth_states.items() if exp < now]
    for k in expired:
        _oauth_states.pop(k, None)
    state = secrets.token_urlsafe(32)
    _oauth_states[state] = now + _OAUTH_STATE_TTL_SECONDS
    return state


def _consume_oauth_state(state: str | None) -> bool:
    if not state:
        return False
    exp = _oauth_states.pop(state, None)
    return exp is not None and exp >= time.time()


@router.get(
    "/oauth/providers",
    summary="Check configured OAuth providers",
    description="Returns which social sign-in providers are configured on this server.",
)
def oauth_providers() -> dict[str, bool]:
    return {
        "google": bool(settings.google_client_id and settings.google_client_secret),
        "apple": bool(
            settings.apple_client_id
            and settings.apple_team_id
            and settings.apple_key_id
            and settings.apple_private_key
        ),
    }


# ── Helpers ──────────────────────────────────────────────────────────────────


def _find_or_create_oauth_user(
    db: Session,
    *,
    email: str,
    display_name: str,
    provider: str,
    provider_id: str,
) -> User:
    """
    Look up a user by email.  If found, link the OAuth provider.
    If not found, create a new OAuth-only account (no password).
    """
    user = db.query(User).filter(User.email == email.lower().strip()).first()

    if user:
        # Link the provider if not already linked
        if not user.auth_provider:
            user.auth_provider = provider
            user.auth_provider_id = provider_id
            db.commit()
            db.refresh(user)
        return user

    # Create new OAuth-only user
    import uuid

    user = User(
        id=uuid.uuid4(),
        email=email.lower().strip(),
        display_name=display_name or email.split("@")[0],
        password_hash=None,  # No password for OAuth accounts
        auth_provider=provider,
        auth_provider_id=provider_id,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _issue_token(user: User) -> TokenResponse:
    """Create JWT and return a TokenResponse for the given user."""
    token = create_access_token(
        subject=str(user.id),
        extra_claims={"email": user.email, "display_name": user.display_name},
    )
    return TokenResponse(
        access_token=token,
        token_type="bearer",
        user=UserResponse.model_validate(user),
    )


# ── Google OAuth 2.0 ────────────────────────────────────────────────────────

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v2/userinfo"


@router.get(
    "/google/login",
    summary="Initiate Google OAuth login",
    description="Redirects to Google's OAuth consent screen.",
)
def google_login():
    """Redirect browser to Google OAuth consent page."""
    if not settings.google_client_id or not settings.google_client_secret:
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail=(
                "Google OAuth is not configured. "
                "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your .env file."
            ),
        )

    # Generate CSRF state token
    state = _create_oauth_state()

    params = {
        "client_id": settings.google_client_id,
        "redirect_uri": settings.google_redirect_uri,
        "response_type": "code",
        "scope": "openid email profile",
        "access_type": "offline",
        "prompt": "select_account",
        "state": state,
    }
    query = urlencode(params)
    return RedirectResponse(url=f"{GOOGLE_AUTH_URL}?{query}")


@router.get(
    "/google/callback",
    summary="Google OAuth callback",
    description="Handles the redirect from Google after user consent.",
)
async def google_callback(
    code: str | None = None,
    error: str | None = None,
    state: str | None = None,
    db: Session = Depends(get_db),
):
    """Exchange authorization code for tokens, verify identity, create session."""
    if error:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Google OAuth error: {error}",
        )

    # Validate CSRF state
    if not _consume_oauth_state(state):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or missing OAuth state parameter (CSRF check failed).",
        )

    if not code:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Missing authorization code from Google.",
        )

    # Exchange code for tokens
    async with httpx.AsyncClient(timeout=15.0) as client:
        token_response = await client.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": settings.google_client_id,
                "client_secret": settings.google_client_secret,
                "redirect_uri": settings.google_redirect_uri,
                "grant_type": "authorization_code",
            },
        )

    if token_response.status_code != 200:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to exchange authorization code with Google.",
        )

    tokens = token_response.json()
    access_token = tokens.get("access_token")

    if not access_token:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No access token returned from Google.",
        )

    # Get user info
    async with httpx.AsyncClient(timeout=10.0) as client:
        userinfo_response = await client.get(
            GOOGLE_USERINFO_URL,
            headers={"Authorization": f"Bearer {access_token}"},
        )

    if userinfo_response.status_code != 200:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to retrieve user info from Google.",
        )

    userinfo = userinfo_response.json()
    email = userinfo.get("email")
    name = userinfo.get("name", "")
    google_id = userinfo.get("id", "")

    if not email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google account does not have an email address.",
        )

    user = _find_or_create_oauth_user(
        db,
        email=email,
        display_name=name,
        provider="google",
        provider_id=google_id,
    )

    token_resp = _issue_token(user)

    # Redirect to frontend with token as URL fragment (never in query string)
    frontend_url = settings.allowed_origins[0] if settings.allowed_origins else "http://localhost:3000"
    redirect_url = f"{frontend_url}/login#oauth_token={token_resp.access_token}&oauth_provider=google"
    return RedirectResponse(url=redirect_url)


# ── Apple Sign In (OIDC) ────────────────────────────────────────────────────

APPLE_AUTH_URL = "https://appleid.apple.com/auth/authorize"
APPLE_TOKEN_URL = "https://appleid.apple.com/auth/token"
APPLE_KEYS_URL = "https://appleid.apple.com/auth/keys"


def _create_apple_client_secret() -> str:
    """
    Generate a short-lived JWT client_secret for Apple Sign In.
    Required because Apple uses JWT-based client authentication.
    """
    import time

    headers = {
        "kid": settings.apple_key_id,
        "alg": "ES256",
    }
    payload = {
        "iss": settings.apple_team_id,
        "iat": int(time.time()),
        "exp": int(time.time()) + 86400 * 180,  # 180 days max
        "aud": "https://appleid.apple.com",
        "sub": settings.apple_client_id,
    }

    return pyjwt.encode(
        payload,
        settings.apple_private_key,
        algorithm="ES256",
        headers=headers,
    )


@router.get(
    "/apple/login",
    summary="Initiate Apple Sign In",
    description="Redirects to Apple's OAuth consent screen.",
)
def apple_login():
    """Redirect browser to Apple Sign In page."""
    if not settings.apple_client_id or not settings.apple_team_id:
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail=(
                "Apple Sign In is not configured. "
                "Set APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID, and "
                "APPLE_PRIVATE_KEY in your .env file."
            ),
        )

    state = _create_oauth_state()
    params = {
        "client_id": settings.apple_client_id,
        "redirect_uri": settings.apple_redirect_uri,
        "response_type": "code",
        "scope": "name email",
        "response_mode": "form_post",
        "state": state,
    }
    query = urlencode(params)
    return RedirectResponse(url=f"{APPLE_AUTH_URL}?{query}")


@router.post(
    "/apple/callback",
    summary="Apple Sign In callback",
    description="Handles the form_post redirect from Apple after user consent.",
)
async def apple_callback(
    request: Request,
    db: Session = Depends(get_db),
):
    """Exchange authorization code for tokens, verify identity, create session."""
    form = await request.form()
    code = form.get("code")
    error_val = form.get("error")
    state = form.get("state")
    user_data = form.get("user")  # JSON string, only on first auth

    if error_val:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Apple Sign In error: {error_val}",
        )

    if not _consume_oauth_state(str(state) if state else None):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or missing OAuth state parameter (CSRF check failed).",
        )

    if not code:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Missing authorization code from Apple.",
        )

    # Generate client_secret JWT
    try:
        client_secret = _create_apple_client_secret()
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to generate Apple client secret: {e}",
        )

    # Exchange code for tokens
    async with httpx.AsyncClient(timeout=15.0) as client:
        token_response = await client.post(
            APPLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": settings.apple_client_id,
                "client_secret": client_secret,
                "redirect_uri": settings.apple_redirect_uri,
                "grant_type": "authorization_code",
            },
        )

    if token_response.status_code != 200:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to exchange authorization code with Apple.",
        )

    tokens = token_response.json()
    id_token = tokens.get("id_token")

    if not id_token:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No ID token returned from Apple.",
        )

    # Decode the ID token (verify signature using Apple's public keys)
    try:
        # Fetch Apple's public keys
        async with httpx.AsyncClient(timeout=10.0) as client:
            keys_response = await client.get(APPLE_KEYS_URL)
        apple_keys = keys_response.json()

        # Decode header to get 'kid'
        unverified_header = pyjwt.get_unverified_header(id_token)
        kid = unverified_header.get("kid")

        # Find matching key
        matching_key = None
        for key in apple_keys.get("keys", []):
            if key.get("kid") == kid:
                matching_key = key
                break

        if not matching_key:
            raise ValueError("No matching Apple public key found")

        # Build public key from JWK
        from jwt.algorithms import RSAAlgorithm

        public_key = RSAAlgorithm.from_jwk(matching_key)

        claims = pyjwt.decode(
            id_token,
            public_key,
            algorithms=["RS256"],
            audience=settings.apple_client_id,
            issuer="https://appleid.apple.com",
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Failed to verify Apple ID token: {e}",
        )

    apple_sub = claims.get("sub", "")
    email = claims.get("email", "")

    # Apple only provides name on first authorization
    display_name = ""
    if user_data:
        import json

        try:
            user_info = json.loads(user_data) if isinstance(user_data, str) else {}
            first = user_info.get("name", {}).get("firstName", "")
            last = user_info.get("name", {}).get("lastName", "")
            display_name = f"{first} {last}".strip()
        except Exception:
            pass

    if not email:
        # Apple may hide email via Private Relay — use sub as fallback lookup
        existing = db.query(User).filter(
            User.auth_provider == "apple",
            User.auth_provider_id == apple_sub,
        ).first()
        if existing:
            token_resp = _issue_token(existing)
            frontend_url = settings.allowed_origins[0] if settings.allowed_origins else "http://localhost:3000"
            return RedirectResponse(
                url=f"{frontend_url}/login#oauth_token={token_resp.access_token}&oauth_provider=apple"
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Apple did not provide an email address. Please try again.",
        )

    user = _find_or_create_oauth_user(
        db,
        email=email,
        display_name=display_name or email.split("@")[0],
        provider="apple",
        provider_id=apple_sub,
    )

    token_resp = _issue_token(user)
    frontend_url = settings.allowed_origins[0] if settings.allowed_origins else "http://localhost:3000"
    redirect_url = f"{frontend_url}/login#oauth_token={token_resp.access_token}&oauth_provider=apple"
    return RedirectResponse(url=redirect_url)
