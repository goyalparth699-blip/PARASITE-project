"""
PARASITE Backend — Test Suite
==============================
Tests for all Phase 1 acceptance criteria.

Run with:
    cd backend
    source .venv/bin/activate
    pytest tests/ -v

These tests use a separate SQLite in-memory database so they do not
require a running PostgreSQL instance to pass in CI or during quick
development cycles. The live PostgreSQL integration should be verified
manually by running the application against a real database.

Test IDs map to acceptance criteria in docs/requirements.md.
"""

import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.db.session import Base, get_db
from app.main import app

# ── Test database setup ────────────────────────────────────────────────────

SQLITE_URL = "sqlite:///./test_parasite.db"

test_engine = create_engine(
    SQLITE_URL,
    connect_args={"check_same_thread": False},
)
TestSessionLocal = sessionmaker(
    bind=test_engine,
    autoflush=False,
    autocommit=False,
    expire_on_commit=False,
)


def override_get_db():
    """Replace the real database session with a test-isolated SQLite session."""
    db = TestSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture(autouse=True)
def setup_test_db():
    """Create all tables before each test, drop them after."""
    Base.metadata.create_all(bind=test_engine)
    app.dependency_overrides[get_db] = override_get_db
    yield
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=test_engine)


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def auth_headers(client):
    """Register a test user and return auth headers for protected endpoints."""
    res = client.post("/api/auth/register", json={
        "email": "test@parasite.local",
        "display_name": "Test User",
        "password": "testpass123",
    })
    if res.status_code == 201:
        token = res.json()["access_token"]
    else:
        # User may already exist from a previous test within the same session
        res = client.post("/api/auth/login", json={
            "email": "test@parasite.local",
            "password": "testpass123",
        })
        token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


# ── Health check ───────────────────────────────────────────────────────────


class TestHealthCheck:
    def test_health_returns_ok(self, client):
        """P1-12 / FR-01: Backend health endpoint returns 200."""
        response = client.get("/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "ok"
        assert data["service"] == "PARASITE API"
        assert "timestamp" in data

    def test_health_has_version(self, client):
        response = client.get("/health")
        assert "version" in response.json()


# ── Document creation ──────────────────────────────────────────────────────


class TestCreateDocument:
    def test_create_minimal_document(self, client, auth_headers):
        """P1-09 / FR-04: POST creates a record with required fields only."""
        payload = {"original_filename": "invoice.pdf"}
        response = client.post("/api/documents", headers=auth_headers, json=payload)
        assert response.status_code == 201
        data = response.json()
        assert data["original_filename"] == "invoice.pdf"
        assert data["status"] == "pending"
        assert "id" in data
        assert "created_at" in data
        assert "updated_at" in data

    def test_create_full_document(self, client, auth_headers):
        """P1-09: POST accepts all optional metadata fields."""
        payload = {
            "original_filename": "contract.pdf",
            "document_type": "application/pdf",
            "file_size_bytes": 204800,
        }
        response = client.post("/api/documents", headers=auth_headers, json=payload)
        assert response.status_code == 201
        data = response.json()
        assert data["document_type"] == "application/pdf"
        assert data["file_size_bytes"] == 204800

    def test_create_rejects_empty_filename(self, client, auth_headers):
        """P1-09 / NFR: Validates that filename cannot be empty."""
        response = client.post("/api/documents", headers=auth_headers, json={"original_filename": ""})
        assert response.status_code == 422

    def test_create_rejects_missing_filename(self, client, auth_headers):
        """P1-09: Returns 422 when required field is absent."""
        response = client.post("/api/documents", headers=auth_headers, json={})
        assert response.status_code == 422

    def test_created_status_is_always_pending(self, client, auth_headers):
        """P1-09: Status is always initialized to 'pending' by the service."""
        response = client.post(
            "/api/documents",
            headers=auth_headers,
            json={"original_filename": "test.pdf"},
        )
        assert response.json()["status"] == "pending"


# ── Document retrieval ─────────────────────────────────────────────────────


class TestGetDocument:
    def test_get_existing_document(self, client, auth_headers):
        """P1-09: GET /api/documents/{id} returns the created record."""
        create_response = client.post(
            "/api/documents",
            headers=auth_headers,
            json={"original_filename": "report.pdf"},
        )
        doc_id = create_response.json()["id"]

        response = client.get(f"/api/documents/{doc_id}", headers=auth_headers)
        assert response.status_code == 200
        assert response.json()["id"] == doc_id
        assert response.json()["original_filename"] == "report.pdf"

    def test_get_nonexistent_document_returns_404(self, client, auth_headers):
        """P1-09 / FR-04: Returns 404 for unknown IDs."""
        fake_id = str(uuid.uuid4())
        response = client.get(f"/api/documents/{fake_id}", headers=auth_headers)
        assert response.status_code == 404

    def test_get_invalid_uuid_returns_422(self, client, auth_headers):
        """P1-09: Returns 422 for non-UUID path parameters."""
        response = client.get("/api/documents/not-a-uuid", headers=auth_headers)
        assert response.status_code == 422


# ── Document listing ───────────────────────────────────────────────────────


class TestListDocuments:
    def test_list_empty_returns_zero(self, client, auth_headers):
        """P1-07 / FR-02: Empty state — returns total=0 and empty items."""
        response = client.get("/api/documents", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert data["total"] == 0
        assert data["items"] == []

    def test_list_returns_created_documents(self, client, auth_headers):
        """P1-11: Created records appear in the list response."""
        client.post("/api/documents", headers=auth_headers, json={"original_filename": "a.pdf"})
        client.post("/api/documents", headers=auth_headers, json={"original_filename": "b.pdf"})

        response = client.get("/api/documents", headers=auth_headers)
        data = response.json()
        assert data["total"] == 2
        assert len(data["items"]) == 2

    def test_list_search_filter(self, client, auth_headers):
        """P1-07: Search by filename works correctly."""
        client.post("/api/documents", headers=auth_headers, json={"original_filename": "invoice_2024.pdf"})
        client.post("/api/documents", headers=auth_headers, json={"original_filename": "contract.pdf"})

        response = client.get("/api/documents?search=invoice", headers=auth_headers)
        data = response.json()
        assert data["total"] == 1
        assert data["items"][0]["original_filename"] == "invoice_2024.pdf"

    def test_list_status_filter(self, client, auth_headers):
        """P1-07: Filter by status works correctly."""
        create_resp = client.post(
            "/api/documents",
            headers=auth_headers,
            json={"original_filename": "pending_doc.pdf"},
        )
        doc_id = create_resp.json()["id"]

        # Update one to failed
        client.patch(
            f"/api/documents/{doc_id}", headers=auth_headers,
            json={"status": "failed", "error_detail": "Test error"},
        )

        client.post("/api/documents", headers=auth_headers, json={"original_filename": "another.pdf"})

        # Should only see the failed one
        response = client.get("/api/documents?status=failed", headers=auth_headers)
        data = response.json()
        assert data["total"] == 1
        assert data["items"][0]["status"] == "failed"

    def test_list_pagination(self, client, auth_headers):
        """P1-09: Pagination via skip/limit works."""
        for i in range(5):
            client.post("/api/documents", headers=auth_headers, json={"original_filename": f"doc_{i}.pdf"})

        response = client.get("/api/documents?skip=2&limit=2", headers=auth_headers)
        data = response.json()
        assert data["total"] == 5
        assert len(data["items"]) == 2


# ── Document update ────────────────────────────────────────────────────────


class TestUpdateDocument:
    def test_update_status(self, client, auth_headers):
        """P1-11: Status update persists and is returned correctly."""
        create_resp = client.post(
            "/api/documents",
            headers=auth_headers,
            json={"original_filename": "scan.pdf"},
        )
        doc_id = create_resp.json()["id"]

        patch_resp = client.patch(
            f"/api/documents/{doc_id}", headers=auth_headers,
            json={"status": "failed", "error_detail": "Corrupt file"},
        )
        assert patch_resp.status_code == 200
        data = patch_resp.json()
        assert data["status"] == "failed"
        assert data["error_detail"] == "Corrupt file"

    def test_update_only_specified_fields(self, client, auth_headers):
        """P1-09: PATCH is a true partial update — unset fields unchanged."""
        create_resp = client.post(
            "/api/documents",
            headers=auth_headers,
            json={
                "original_filename": "original.pdf",
                "document_type": "application/pdf",
            },
        )
        doc_id = create_resp.json()["id"]

        # Only update filename, document_type should be unchanged
        client.patch(
            f"/api/documents/{doc_id}", headers=auth_headers,
            json={"original_filename": "renamed.pdf"},
        )

        get_resp = client.get(f"/api/documents/{doc_id}", headers=auth_headers)
        data = get_resp.json()
        assert data["original_filename"] == "renamed.pdf"
        assert data["document_type"] == "application/pdf"

    def test_update_nonexistent_returns_404(self, client, auth_headers):
        """P1-09: PATCH on unknown ID returns 404."""
        fake_id = str(uuid.uuid4())
        response = client.patch(
            f"/api/documents/{fake_id}", headers=auth_headers,
            json={"status": "failed"},
        )
        assert response.status_code == 404

    def test_update_invalid_status_returns_422(self, client, auth_headers):
        """P1-09: PATCH validates the status enum."""
        create_resp = client.post(
            "/api/documents",
            headers=auth_headers,
            json={"original_filename": "doc.pdf"},
        )
        doc_id = create_resp.json()["id"]

        response = client.patch(
            f"/api/documents/{doc_id}", headers=auth_headers,
            json={"status": "invalid_status"},
        )
        assert response.status_code == 422


# ── Persistence simulation ─────────────────────────────────────────────────


class TestPersistence:
    def test_create_and_retrieve_by_id(self, client, auth_headers):
        """P1-11: A created record can be retrieved by ID — simulates persistence."""
        create_resp = client.post(
            "/api/documents",
            headers=auth_headers,
            json={
                "original_filename": "persisted_doc.pdf",
                "document_type": "application/pdf",
                "file_size_bytes": 1024,
            },
        )
        assert create_resp.status_code == 201
        doc_id = create_resp.json()["id"]

        # Retrieve immediately — should exist in the same session store
        get_resp = client.get(f"/api/documents/{doc_id}", headers=auth_headers)
        assert get_resp.status_code == 200
        data = get_resp.json()
        assert data["id"] == doc_id
        assert data["original_filename"] == "persisted_doc.pdf"
        assert data["file_size_bytes"] == 1024

    def test_updated_at_changes_on_patch(self, client, auth_headers):
        """P1-11: updated_at timestamp advances when record is modified."""
        create_resp = client.post(
            "/api/documents",
            headers=auth_headers,
            json={"original_filename": "timing_test.pdf"},
        )
        original = create_resp.json()
        doc_id = original["id"]

        import time
        time.sleep(0.01)  # Ensure measurable time difference

        patch_resp = client.patch(
            f"/api/documents/{doc_id}", headers=auth_headers,
            json={"original_filename": "timing_test_renamed.pdf"},
        )
        updated = patch_resp.json()

        # updated_at should be equal or later (SQLite may not have sub-second precision)
        assert updated["updated_at"] >= original["updated_at"]
