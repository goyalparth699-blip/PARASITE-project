"""
PARASITE Backend — Authentication & User API Tests
==================================================
Tests user registration, JWT token generation, login verification,
session persistence (/api/auth/me), profile updating, password changes,
and document ownership association.
"""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.main import app
from app.db.session import SessionLocal, get_db
from app.models.user import User
from app.models.document import Document
from app.services.user_service import (
    get_user_by_email,
    seed_default_demo_user,
    DEMO_USER_EMAIL,
    DEMO_USER_PASSWORD,
)


client = TestClient(app)


def _ensure_demo_user():
    db = SessionLocal()
    try:
        seed_default_demo_user(db)
    finally:
        db.close()


def test_seed_demo_user_endpoint():
    """Verify /api/auth/seed-demo requires auth and succeeds when authenticated."""
    _ensure_demo_user()
    # Unauthenticated request must be rejected
    unauth_resp = client.post("/api/auth/seed-demo")
    assert unauth_resp.status_code == 401

    login_resp = client.post(
        "/api/auth/login",
        json={"email": DEMO_USER_EMAIL, "password": DEMO_USER_PASSWORD},
    )
    token = login_resp.json()["access_token"]

    resp = client.post(
        "/api/auth/seed-demo",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["email"] == DEMO_USER_EMAIL
    assert data["display_name"] == "Parth Goyal"
    assert "id" in data
    assert "password_hash" not in data


def test_login_demo_user_success():
    """Verify demo user can authenticate and obtain a valid JWT token."""
    _ensure_demo_user()

    resp = client.post(
        "/api/auth/login",
        json={"email": DEMO_USER_EMAIL, "password": DEMO_USER_PASSWORD},
    )
    assert resp.status_code == 200
    payload = resp.json()
    assert "access_token" in payload
    assert payload["token_type"] == "bearer"
    assert payload["user"]["email"] == DEMO_USER_EMAIL


def test_login_invalid_password():
    """Verify invalid password returns 401 Unauthorized."""
    client.post("/api/auth/seed-demo")
    resp = client.post(
        "/api/auth/login",
        json={"email": DEMO_USER_EMAIL, "password": "WrongPassword999!"},
    )
    assert resp.status_code == 401
    assert "Invalid email or password" in resp.json()["detail"]


def test_register_and_login_flow():
    """Verify registration creates a user, issues a token, and prevents duplicate registration."""
    import uuid
    uid = uuid.uuid4().hex[:8]
    reg_email = f"student_{uid}@parasite.local"
    reg_password = "SecurePassword123"

    # Register
    resp = client.post(
        "/api/auth/register",
        json={
            "email": reg_email,
            "display_name": "Test Student",
            "password": reg_password,
        },
    )
    assert resp.status_code == 201
    reg_data = resp.json()
    assert reg_data["user"]["email"] == reg_email
    assert reg_data["user"]["display_name"] == "Test Student"
    token = reg_data["access_token"]
    assert token

    # Duplicate registration fails
    dup_resp = client.post(
        "/api/auth/register",
        json={
            "email": reg_email,
            "display_name": "Test Student Duplicate",
            "password": reg_password,
        },
    )
    assert dup_resp.status_code == 400
    assert "already exists" in dup_resp.json()["detail"]

    # Login with newly registered user
    login_resp = client.post(
        "/api/auth/login",
        json={"email": reg_email, "password": reg_password},
    )
    assert login_resp.status_code == 200
    assert login_resp.json()["user"]["email"] == reg_email


def test_get_me_authenticated():
    """Verify /api/auth/me returns the profile of the token owner."""
    client.post("/api/auth/seed-demo")
    login_resp = client.post(
        "/api/auth/login",
        json={"email": DEMO_USER_EMAIL, "password": DEMO_USER_PASSWORD},
    )
    token = login_resp.json()["access_token"]

    # Fetch profile with bearer token
    resp = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    profile = resp.json()
    assert profile["email"] == DEMO_USER_EMAIL
    assert profile["display_name"] == "Parth Goyal"


def test_get_me_unauthenticated():
    """Verify /api/auth/me returns 401 if token is absent or invalid."""
    # Missing token
    resp_no_token = client.get("/api/auth/me")
    assert resp_no_token.status_code == 401

    # Invalid token
    resp_bad_token = client.get(
        "/api/auth/me", headers={"Authorization": "Bearer invalid_gibberish_token"}
    )
    assert resp_bad_token.status_code == 401


def test_update_profile_and_change_password():
    """Verify profile updating and password changing with verification."""
    import uuid
    uid = uuid.uuid4().hex[:8]
    unique_email = f"changepw_{uid}@parasite.local"
    pw_orig = "initialPassword123"
    pw_new = "updatedPassword456"

    # Register
    reg_resp = client.post(
        "/api/auth/register",
        json={"email": unique_email, "display_name": "Initial Name", "password": pw_orig},
    )
    token = reg_resp.json()["access_token"]

    # Update profile
    prof_resp = client.put(
        "/api/auth/profile",
        json={"display_name": "Updated Name"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert prof_resp.status_code == 200
    assert prof_resp.json()["display_name"] == "Updated Name"

    # Try changing password with wrong current password -> 400
    fail_pw_resp = client.post(
        "/api/auth/change-password",
        json={"current_password": "WrongPassword", "new_password": pw_new},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert fail_pw_resp.status_code == 400

    # Change password with correct current password -> 200
    ok_pw_resp = client.post(
        "/api/auth/change-password",
        json={"current_password": pw_orig, "new_password": pw_new},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert ok_pw_resp.status_code == 200
    assert "updated successfully" in ok_pw_resp.json()["message"]

    # Login with old password fails
    old_login = client.post(
        "/api/auth/login",
        json={"email": unique_email, "password": pw_orig},
    )
    assert old_login.status_code == 401

    # Login with new password succeeds
    new_login = client.post(
        "/api/auth/login",
        json={"email": unique_email, "password": pw_new},
    )
    assert new_login.status_code == 200


def test_upload_document_associates_authenticated_user():
    """Verify that uploading a document with a valid JWT token links user_id to the document."""
    client.post("/api/auth/seed-demo")
    login_resp = client.post(
        "/api/auth/login",
        json={"email": DEMO_USER_EMAIL, "password": DEMO_USER_PASSWORD},
    )
    token = login_resp.json()["access_token"]
    user_id = login_resp.json()["user"]["id"]

    sample_content = b"INVOICE #9876\nTotal Due: $450.00\nVendor: Global Tech Inc"
    files = {"file": ("auth_test_invoice.txt", sample_content, "text/plain")}

    upload_resp = client.post(
        "/api/documents/upload",
        files=files,
        headers={"Authorization": f"Bearer {token}"},
    )
    assert upload_resp.status_code == 201
    doc_data = upload_resp.json()["document"]
    assert doc_data["user_id"] == user_id
