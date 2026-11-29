"""
PARASITE Backend Tests — Analytics, Watched Folders, and Settings APIs
======================================================================
Tests verifying the Phase 3 UI/UX and functionality update endpoints:
- GET /api/analytics
- GET, POST, PATCH, DELETE /api/watched-folders
- POST /api/watched-folders/{id}/scan
- GET, PUT, POST /api/settings
- Server-side document filtering and sorting query parameters
"""

import pytest
import os
import uuid
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def _register_and_get_headers() -> dict:
    """Register a unique user and return auth headers."""
    uid = uuid.uuid4().hex[:8]
    email = f"ui_test_{uid}@parasite.local"
    resp = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "display_name": f"UI Tester {uid}",
            "password": "password123",
        },
    )
    assert resp.status_code == 201
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


class TestAnalyticsAPI:
    def test_get_analytics_all(self):
        headers = _register_and_get_headers()
        response = client.get("/api/analytics?time_range=all", headers=headers)
        assert response.status_code == 200
        data = response.json()
        assert data["time_range"] == "all"
        assert "summary" in data
        assert "type_distribution" in data
        assert "status_distribution" in data
        assert "outcomes_by_type" in data
        assert "processing_trend" in data
        assert "recent_documents" in data

        summary = data["summary"]
        assert "total" in summary
        assert "processed" in summary
        assert "success_rate" in summary
        assert "avg_confidence" in summary

    def test_get_analytics_time_ranges(self):
        headers = _register_and_get_headers()
        for tr in ["today", "7d", "30d", "all"]:
            response = client.get(f"/api/analytics?time_range={tr}", headers=headers)
            assert response.status_code == 200
            assert response.json()["time_range"] == tr


class TestWatchedFoldersAPI:
    def get_auth_headers(self):
        uid = uuid.uuid4().hex[:8]
        email = f"wf_tester_{uid}@parasite.local"
        resp = client.post(
            "/api/auth/register",
            json={
                "email": email,
                "display_name": f"WF Tester {uid}",
                "password": "password123",
            },
        )
        assert resp.status_code == 201
        token = resp.json()["access_token"]
        return {"Authorization": f"Bearer {token}"}

    def test_list_and_create_watched_folder(self):
        headers = self.get_auth_headers()
        # 1. List
        list_resp = client.get("/api/watched-folders", headers=headers)
        assert list_resp.status_code == 200
        initial_folders = list_resp.json()
        assert isinstance(initial_folders, list)

        # 2. Create
        test_path = "storage/test_watched_" + uuid.uuid4().hex[:6]
        create_resp = client.post(
            "/api/watched-folders",
            json={
                "name": "Test Drop Folder",
                "folder_path": test_path,
                "process_automatically": True,
                "run_ocr": True,
                "run_ai": True,
                "detect_duplicates": True,
                "require_review": True,
            },
            headers=headers,
        )
        assert create_resp.status_code == 201
        folder = create_resp.json()
        folder_id = folder["id"]
        assert folder["name"] == "Test Drop Folder"
        assert folder["is_active"] is True
        assert os.path.exists(test_path)

        # 3. Update / Patch
        patch_resp = client.patch(
            f"/api/watched-folders/{folder_id}",
            json={"is_active": False, "name": "Renamed Test Folder"},
            headers=headers,
        )
        assert patch_resp.status_code == 200
        updated = patch_resp.json()
        assert updated["is_active"] is False
        assert updated["name"] == "Renamed Test Folder"

        # 4. Scan
        scan_resp = client.post(f"/api/watched-folders/{folder_id}/scan", headers=headers)
        assert scan_resp.status_code == 200
        scan_data = scan_resp.json()
        assert "processed_count" in scan_data

        # 5. Delete
        del_resp = client.delete(f"/api/watched-folders/{folder_id}", headers=headers)
        assert del_resp.status_code == 204

        # Clean up directory
        if os.path.exists(test_path):
            os.rmdir(test_path)


class TestSettingsAPI:
    def test_get_settings(self):
        headers = _register_and_get_headers()
        resp = client.get("/api/settings", headers=headers)
        assert resp.status_code == 200
        data = resp.json()
        assert "user_display_name" in data
        assert "default_view" in data
        assert "confidence_threshold" in data

    def test_update_settings(self):
        headers = _register_and_get_headers()
        resp = client.put(
            "/api/settings",
            json={
                "user_display_name": "Lead Researcher",
                "default_view": "cards",
                "confidence_threshold": 0.75,
            },
            headers=headers,
        )
        assert resp.status_code == 200
        updated = resp.json()
        assert updated["user_display_name"] == "Lead Researcher"
        assert updated["default_view"] == "cards"
        assert updated["confidence_threshold"] == 0.75

    def test_reset_settings(self):
        headers = _register_and_get_headers()
        resp = client.post("/api/settings/reset", headers=headers)
        assert resp.status_code == 200
        reset_data = resp.json()
        assert reset_data["default_view"] == "table"


class TestDocumentFilterAndSortAPI:
    def test_filter_and_sort_documents(self):
        headers = _register_and_get_headers()
        resp = client.get(
            "/api/documents?sort_by=created_at&sort_order=desc&limit=10",
            headers=headers,
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "total" in data
        assert "items" in data

        # Test filtering
        resp_filtered = client.get(
            "/api/documents?document_type=Invoices&file_type=pdf&sort_by=file_size_bytes&sort_order=asc",
            headers=headers,
        )
        assert resp_filtered.status_code == 200


class TestDocumentActionsAPI:
    def test_preview_approve_and_retry(self):
        headers = _register_and_get_headers()
        # 1. Upload a document
        pdf_content = b"%PDF-1.4\n1 0 obj\n<< /Title (Invoice INV-999) >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF"
        upload_resp = client.post(
            "/api/documents/upload",
            files={"file": ("test_invoice_action.pdf", pdf_content, "application/pdf")},
            headers=headers,
        )
        assert upload_resp.status_code == 201
        doc_id = upload_resp.json()["document"]["id"]

        # 2. Test Preview endpoint
        preview_resp = client.get(f"/api/documents/{doc_id}/preview", headers=headers)
        assert preview_resp.status_code == 200
        assert "inline" in preview_resp.headers.get("content-disposition", "")
        assert preview_resp.headers.get("content-type") == "application/pdf"

        # 3. Test Approve endpoint
        approve_resp = client.post(f"/api/documents/{doc_id}/approve", headers=headers)
        assert approve_resp.status_code == 200
        assert approve_resp.json()["status"] == "processed"

        # 4. Test Retry endpoint
        retry_resp = client.post(f"/api/documents/{doc_id}/retry", headers=headers)
        assert retry_resp.status_code == 200
        assert retry_resp.json()["id"] == doc_id
