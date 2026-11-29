"""
PARASITE Backend — Live PostgreSQL Integration Tests
=====================================================
Verifies that CRUD operations write directly to the real local PostgreSQL database,
confirming table persistence, index queries, and data integrity on PostgreSQL 16.
"""

import uuid
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.core.config import settings
from app.db.session import engine, SessionLocal
from app.main import app


@pytest.fixture(scope="module")
def live_client():
    """Client that connects to the live FastAPI app and PostgreSQL database without overrides."""
    # Verify connection to PostgreSQL
    with engine.connect() as conn:
        result = conn.execute(text("SELECT version();")).scalar()
        assert "PostgreSQL" in result, f"Expected PostgreSQL, got {result}"

    with TestClient(app) as client:
        yield client


@pytest.fixture(scope="module")
def live_auth_headers(live_client):
    """Register a test user against the live database and return auth headers."""
    uid = uuid.uuid4().hex[:8]
    email = f"live_test_{uid}@parasite.local"
    res = live_client.post("/api/auth/register", json={
        "email": email,
        "display_name": f"Live Tester {uid}",
        "password": "testpass123",
    })
    if res.status_code == 201:
        token = res.json()["access_token"]
    else:
        res = live_client.post("/api/auth/login", json={
            "email": email,
            "password": "testpass123",
        })
        token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


class TestLivePostgresPersistence:
    def test_live_postgres_crud_and_persistence(self, live_client, live_auth_headers):
        """P1-11 / P1-12: Full lifecycle test against live PostgreSQL."""
        test_filename = f"live_test_{uuid.uuid4().hex[:8]}.pdf"
        
        # 1. Create document via API
        create_resp = live_client.post(
            "/api/documents",
            headers=live_auth_headers,
            json={
                "original_filename": test_filename,
                "document_type": "application/pdf",
                "file_size_bytes": 1048576,
            },
        )
        assert create_resp.status_code == 201
        doc_data = create_resp.json()
        doc_id = doc_data["id"]
        assert doc_data["original_filename"] == test_filename
        assert doc_data["status"] == "pending"

        # 2. Query directly using raw SQL on PostgreSQL to confirm real DB row
        db = SessionLocal()
        try:
            row = db.execute(
                text("SELECT id, original_filename, status, file_size_bytes FROM documents WHERE id = :id"),
                {"id": doc_id},
            ).mappings().first()

            assert row is not None, "Record was not persisted to PostgreSQL!"
            assert str(row["id"]) == doc_id
            assert row["original_filename"] == test_filename
            assert row["status"] == "pending"
            assert row["file_size_bytes"] == 1048576
        finally:
            db.close()

        # 3. Retrieve via GET /api/documents/{id}
        get_resp = live_client.get(f"/api/documents/{doc_id}", headers=live_auth_headers)
        assert get_resp.status_code == 200
        assert get_resp.json()["id"] == doc_id

        # 4. Update status via PATCH /api/documents/{id}
        patch_resp = live_client.patch(
            f"/api/documents/{doc_id}",
            headers=live_auth_headers,
            json={
                "status": "failed",
                "error_detail": "Sample failure for Phase 1 testing",
            },
        )
        assert patch_resp.status_code == 200
        assert patch_resp.json()["status"] == "failed"

        # 5. Confirm update in PostgreSQL with a fresh, independent DB session
        db2 = SessionLocal()
        try:
            row2 = db2.execute(
                text("SELECT status, error_detail FROM documents WHERE id = :id"),
                {"id": doc_id},
            ).mappings().first()

            assert row2["status"] == "failed"
            assert row2["error_detail"] == "Sample failure for Phase 1 testing"
        finally:
            db2.close()

        # 6. Verify list endpoint contains this record and filters properly
        list_resp = live_client.get(f"/api/documents?search={test_filename}", headers=live_auth_headers)
        assert list_resp.status_code == 200
        items = list_resp.json()["items"]
        assert len(items) == 1
        assert items[0]["id"] == doc_id

    def test_live_postgres_phase2_upload_and_duplicate(self, live_client, live_auth_headers):
        """P2-01 through P2-09: Live PostgreSQL upload and duplicate detection test."""
        unique_content = f"PARASITE Phase 2 Live Test content {uuid.uuid4()}".encode("utf-8")
        test_filename = f"invoice_live_{uuid.uuid4().hex[:6]}.txt"

        # 1. First upload
        resp1 = live_client.post(
            "/api/documents/upload",
            files={"file": (test_filename, unique_content, "text/plain")},
            headers=live_auth_headers,
        )
        assert resp1.status_code == 201
        data1 = resp1.json()
        assert data1["is_duplicate"] is False
        doc1 = data1["document"]
        assert doc1["sha256_hash"] is not None
        assert doc1["stored_filename"] is not None
        assert doc1["file_path"] is not None
        assert doc1["status"] in ("processed", "review_required", "pending")

        # 2. Verify rows in PostgreSQL directly
        db = SessionLocal()
        try:
            row = db.execute(
                text("SELECT id, sha256_hash, stored_filename, status FROM documents WHERE id = :id"),
                {"id": doc1["id"]},
            ).mappings().first()
            assert row is not None
            assert row["sha256_hash"] == doc1["sha256_hash"]

            log_count = db.execute(
                text("SELECT count(*) FROM processing_logs WHERE document_id = :id"),
                {"id": doc1["id"]},
            ).scalar()
            assert log_count > 0, "Processing logs should be written to Postgres"
        finally:
            db.close()

        # 3. Second upload with identical content (duplicate test)
        resp2 = live_client.post(
            "/api/documents/upload",
            files={"file": (f"copy_{test_filename}", unique_content, "text/plain")},
            headers=live_auth_headers,
        )
        assert resp2.status_code == 201
        data2 = resp2.json()
        assert data2["is_duplicate"] is True
        assert data2["duplicate_of_id"] == doc1["id"]
        assert data2["document"]["status"] == "duplicate"
