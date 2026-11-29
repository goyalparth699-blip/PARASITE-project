"""
PARASITE Backend — Phase II Automation & Ingestion Tests
=========================================================
Tests for:
- Document upload validation (MIME, size, executable rejection, path traversal)
- Content-based SHA-256 calculation
- Content duplicate detection
- Deterministic file naming and folder organization
- Processing logs audit trail
- Download endpoint
- Incoming folder watcher controls
"""

import io
import uuid
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.session import Base, get_db
from app.main import app
from app.models.document import Document
from app.models.processing_log import ProcessingLog
from app.services import storage_service

# SQLite in-memory engine for unit testing
TEST_DATABASE_URL = "sqlite:///:memory:"

test_engine = create_engine(
    TEST_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture(autouse=True)
def setup_test_db():
    Base.metadata.create_all(bind=test_engine)
    app.dependency_overrides[get_db] = override_get_db
    yield
    Base.metadata.drop_all(bind=test_engine)
    app.dependency_overrides.clear()


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def auth_headers(client):
    """Register a test user and return auth headers for protected endpoints."""
    uid = uuid.uuid4().hex[:8]
    res = client.post("/api/auth/register", json={
        "email": f"p2test_{uid}@parasite.local",
        "display_name": "Phase2 Tester",
        "password": "testpass123",
    })
    if res.status_code == 201:
        token = res.json()["access_token"]
    else:
        res = client.post("/api/auth/login", json={
            "email": f"p2test_{uid}@parasite.local",
            "password": "testpass123",
        })
        token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


# ── Sample File Fixtures ────────────────────────────────────────────────────

PDF_CONTENT = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF"
PNG_CONTENT = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
TXT_CONTENT = b"Vendor Agreement 2026. Terms and conditions of document delivery."


# ── Validation Tests ────────────────────────────────────────────────────────


class TestValidationAndSecurity:
    def test_upload_valid_pdf(self, client, auth_headers):
        files = {"file": ("invoice_sample.pdf", PDF_CONTENT, "application/pdf")}
        response = client.post("/api/documents/upload", files=files, headers=auth_headers)
        assert response.status_code == 201
        data = response.json()
        assert data["is_duplicate"] is False
        assert data["document"]["original_filename"] == "invoice_sample.pdf"
        assert data["document"]["document_type"] == "Invoices"
        assert data["document"]["sha256_hash"] is not None
        assert data["document"]["stored_filename"].startswith("Invoices_")

    def test_upload_valid_png(self, client, auth_headers):
        files = {"file": ("report_graph.png", PNG_CONTENT, "image/png")}
        response = client.post("/api/documents/upload", files=files, headers=auth_headers)
        assert response.status_code == 201
        data = response.json()
        assert data["document"]["document_type"] == "Reports"
        assert data["document"]["mime_type"] == "image/png"

    def test_upload_rejects_empty_file(self, client, auth_headers):
        files = {"file": ("empty.pdf", b"", "application/pdf")}
        response = client.post("/api/documents/upload", files=files, headers=auth_headers)
        assert response.status_code == 400
        assert "empty" in response.json()["detail"].lower()

    def test_upload_rejects_executable_file(self, client, auth_headers):
        files = {"file": ("malicious.exe", b"MZ\x90\x00", "application/x-msdownload")}
        response = client.post("/api/documents/upload", files=files, headers=auth_headers)
        assert response.status_code == 400
        assert "forbidden" in response.json()["detail"].lower()

    def test_upload_rejects_script_file(self, client, auth_headers):
        files = {"file": ("script.sh", b"#!/bin/bash\nrm -rf /", "application/x-sh")}
        response = client.post("/api/documents/upload", files=files, headers=auth_headers)
        assert response.status_code == 400
        assert "forbidden" in response.json()["detail"].lower()

    def test_upload_rejects_corrupted_pdf_magic_bytes(self, client, auth_headers):
        files = {"file": ("fake.pdf", b"This is not a real PDF file header", "application/pdf")}
        response = client.post("/api/documents/upload", files=files, headers=auth_headers)
        assert response.status_code == 400
        assert "invalid pdf" in response.json()["detail"].lower()

    def test_sanitizes_path_traversal_in_filename(self, client, auth_headers):
        files = {"file": ("../../etc/passwd.txt", b"Safe plain text content", "text/plain")}
        response = client.post("/api/documents/upload", files=files, headers=auth_headers)
        assert response.status_code == 201
        doc = response.json()["document"]
        # Filename should be sanitized, without ../
        assert ".." not in doc["stored_filename"]
        assert "passwd.txt" in doc["stored_filename"]


# ── SHA-256 and Duplicate Detection Tests ───────────────────────────────────


class TestDuplicateDetection:
    def test_duplicate_upload_is_detected(self, client, auth_headers):
        # 1. First upload
        files1 = {"file": ("original_contract.pdf", PDF_CONTENT, "application/pdf")}
        resp1 = client.post("/api/documents/upload", files=files1, headers=auth_headers)
        assert resp1.status_code == 201
        doc1 = resp1.json()["document"]
        assert resp1.json()["is_duplicate"] is False

        # 2. Upload same content with a DIFFERENT filename
        files2 = {"file": ("renamed_copy_contract.pdf", PDF_CONTENT, "application/pdf")}
        resp2 = client.post("/api/documents/upload", files=files2, headers=auth_headers)
        assert resp2.status_code == 201
        res2 = resp2.json()

        assert res2["is_duplicate"] is True
        assert res2["duplicate_of_id"] == doc1["id"]
        assert res2["document"]["status"] == "duplicate"
        assert res2["document"]["sha256_hash"] == doc1["sha256_hash"]
        assert "duplicate" in res2["document"]["error_detail"].lower()
        assert "duplicates" in res2["document"]["file_path"]

    def test_different_content_is_not_duplicate(self, client, auth_headers):
        files1 = {"file": ("doc_a.txt", b"Content A", "text/plain")}
        files2 = {"file": ("doc_b.txt", b"Content B", "text/plain")}

        resp1 = client.post("/api/documents/upload", files=files1, headers=auth_headers)
        resp2 = client.post("/api/documents/upload", files=files2, headers=auth_headers)

        assert resp1.json()["is_duplicate"] is False
        assert resp2.json()["is_duplicate"] is False
        assert resp1.json()["document"]["sha256_hash"] != resp2.json()["document"]["sha256_hash"]


# ── Deterministic Naming and Organization Tests ─────────────────────────────


class TestDeterministicOrganization:
    def test_invoice_organized_in_invoices_directory(self, client, auth_headers):
        files = {"file": ("quarterly_invoice_2026.pdf", PDF_CONTENT, "application/pdf")}
        resp = client.post("/api/documents/upload", files=files, headers=auth_headers)
        doc = resp.json()["document"]
        assert doc["document_type"] == "Invoices"
        assert "organized/Invoices" in doc["file_path"]

    def test_certificate_organized_in_certificates_directory(self, client, auth_headers):
        files = {"file": ("graduation_certificate.png", PNG_CONTENT, "image/png")}
        resp = client.post("/api/documents/upload", files=files, headers=auth_headers)
        doc = resp.json()["document"]
        assert doc["document_type"] == "Certificates"
        assert "organized/Certificates" in doc["file_path"]


# ── Processing Logs Tests ───────────────────────────────────────────────────


class TestProcessingLogs:
    def test_upload_generates_comprehensive_logs(self, client, auth_headers):
        files = {"file": ("audit_report.txt", TXT_CONTENT, "text/plain")}
        upload_resp = client.post("/api/documents/upload", files=files, headers=auth_headers)
        doc_id = upload_resp.json()["document"]["id"]

        logs_resp = client.get(f"/api/documents/{doc_id}/logs", headers=auth_headers)
        assert logs_resp.status_code == 200
        logs = logs_resp.json()
        assert len(logs) >= 5

        stages = [log["stage"] for log in logs]
        assert "intake" in stages
        assert "validation" in stages
        assert "hashing" in stages
        assert "duplicate_check" in stages
        assert "organization" in stages

    def test_duplicate_upload_generates_duplicate_warning_log(self, client, auth_headers):
        files1 = {"file": ("doc1.txt", b"Same body", "text/plain")}
        files2 = {"file": ("doc2.txt", b"Same body", "text/plain")}

        client.post("/api/documents/upload", files=files1, headers=auth_headers)
        resp2 = client.post("/api/documents/upload", files=files2, headers=auth_headers)
        doc2_id = resp2.json()["document"]["id"]

        logs = client.get(f"/api/documents/{doc2_id}/logs", headers=auth_headers).json()
        dup_log = next((l for l in logs if l["stage"] == "duplicate_check"), None)
        assert dup_log is not None
        assert dup_log["status"] == "warning"
        assert "duplicate detected" in dup_log["message"].lower()


# ── File Download Tests ─────────────────────────────────────────────────────


class TestDocumentDownload:
    def test_download_stored_document(self, client, auth_headers):
        files = {"file": ("download_test.txt", TXT_CONTENT, "text/plain")}
        upload_resp = client.post("/api/documents/upload", files=files, headers=auth_headers)
        doc_id = upload_resp.json()["document"]["id"]

        download_resp = client.get(f"/api/documents/{doc_id}/download", headers=auth_headers)
        assert download_resp.status_code == 200
        assert download_resp.content == TXT_CONTENT
        assert "download_test.txt" in download_resp.headers.get("content-disposition", "")


# ── Watcher Controller Tests ────────────────────────────────────────────────


class TestWatcherControls:
    def test_get_watcher_status(self, client, auth_headers):
        resp = client.get("/api/watcher/status", headers=auth_headers)
        assert resp.status_code == 200
        data = resp.json()
        assert "running" in data
        assert "incoming_path" in data

    def test_start_and_stop_watcher(self, client, auth_headers):
        start_resp = client.post("/api/watcher/start", headers=auth_headers)
        assert start_resp.status_code == 200
        assert start_resp.json()["running"] is True

        status_resp = client.get("/api/watcher/status", headers=auth_headers)
        assert status_resp.json()["running"] is True

        stop_resp = client.post("/api/watcher/stop", headers=auth_headers)
        assert stop_resp.status_code == 200
        assert stop_resp.json()["running"] is False
