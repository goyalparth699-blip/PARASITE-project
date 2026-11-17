"""
PARASITE Backend — User Workspace & Watched Folder Isolation Tests
==================================================================
Tests that:
1. Brand new users start with a completely empty workspace:
   - 0 watched folders (NO default folder created)
   - 0 documents
   - 0 activity logs
   - 0 analytics count
2. Watched folders are strictly isolated to the user who created them.
3. Users cannot view, modify, delete, or scan folders belonging to other users.
4. Watchdog file processing associates files with the folder owner's user_id.
"""

import os
import shutil
import tempfile
import uuid
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.db.session import SessionLocal
from app.models.watched_folder import WatchedFolder
from app.models.document import Document
from app.services import watcher_service

client = TestClient(app)


def register_user(email_prefix: str) -> tuple[str, str]:
    """Helper to register a user and return (token, user_id)."""
    uid = uuid.uuid4().hex[:8]
    email = f"{email_prefix}_{uid}@parasite.local"
    resp = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "display_name": f"User {uid}",
            "password": "password123",
        },
    )
    assert resp.status_code == 201
    data = resp.json()
    return data["access_token"], data["user"]["id"]


def test_new_user_starts_with_completely_empty_workspace():
    """Verify a brand-new account has 0 watched folders, 0 documents, 0 logs, and 0 stats."""
    token, user_id = register_user("empty_user")
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Watched folders must be strictly []
    resp_folders = client.get("/api/watched-folders", headers=headers)
    assert resp_folders.status_code == 200
    folders = resp_folders.json()
    assert folders == [], f"Expected empty watched folders for new user, got: {folders}"

    # 2. Documents must be empty
    resp_docs = client.get("/api/documents", headers=headers)
    assert resp_docs.status_code == 200
    docs_data = resp_docs.json()
    assert docs_data["total"] == 0
    assert docs_data["items"] == []

    # 3. Analytics must show 0
    resp_analytics = client.get("/api/analytics", headers=headers)
    assert resp_analytics.status_code == 200
    analytics = resp_analytics.json()
    assert analytics["summary"]["total"] == 0
    assert analytics["summary"]["processed"] == 0
    assert analytics["recent_documents"] == []

    # 4. Activity logs must be empty
    resp_logs = client.get("/api/logs", headers=headers)
    assert resp_logs.status_code == 200
    assert resp_logs.json() == []


def test_watched_folder_creation_and_cross_user_isolation():
    """Verify User A's created folder is visible only to User A and invisible to User B."""
    token_a, user_a_id = register_user("user_a")
    token_b, user_b_id = register_user("user_b")

    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    temp_dir_a = tempfile.mkdtemp(prefix="parasite_test_folder_a_")

    try:
        # User A explicitly creates a folder
        create_resp = client.post(
            "/api/watched-folders",
            json={
                "name": "User A Invoices",
                "folder_path": temp_dir_a,
                "is_active": True,
            },
            headers=headers_a,
        )
        assert create_resp.status_code == 201
        folder_a = create_resp.json()
        assert folder_a["name"] == "User A Invoices"
        assert folder_a["user_id"] == user_a_id
        folder_a_id = folder_a["id"]

        # User A lists folders -> sees Folder A
        list_a = client.get("/api/watched-folders", headers=headers_a).json()
        assert len(list_a) == 1
        assert list_a[0]["id"] == folder_a_id

        # User B lists folders -> MUST be empty []
        list_b = client.get("/api/watched-folders", headers=headers_b).json()
        assert list_b == [], f"User B should see 0 folders, got: {list_b}"

        # User B attempts to access Folder A directly -> 404
        patch_b = client.patch(
            f"/api/watched-folders/{folder_a_id}",
            json={"name": "Hacked Folder"},
            headers=headers_b,
        )
        assert patch_b.status_code == 404

        # User B attempts to delete Folder A -> 404
        delete_b = client.delete(
            f"/api/watched-folders/{folder_a_id}",
            headers=headers_b,
        )
        assert delete_b.status_code == 404

        # User B attempts to trigger scan on Folder A -> 404
        scan_b = client.post(
            f"/api/watched-folders/{folder_a_id}/scan",
            headers=headers_b,
        )
        assert scan_b.status_code == 404

    finally:
        shutil.rmtree(temp_dir_a, ignore_errors=True)


def test_watched_folder_scan_associates_documents_with_owner():
    """Verify that scanning a watched folder attributes resulting documents to folder owner."""
    token_a, user_a_id = register_user("owner_a")
    token_b, user_b_id = register_user("viewer_b")

    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    temp_dir = tempfile.mkdtemp(prefix="parasite_test_scan_")

    try:
        # Place test file into directory
        sample_file = os.path.join(temp_dir, "owner_a_invoice.txt")
        with open(sample_file, "w") as f:
            f.write("INVOICE #5544\nTotal Due: $350.00\nClient: Owner A Test")

        # User A registers the folder
        create_resp = client.post(
            "/api/watched-folders",
            json={
                "name": "Scan Folder A",
                "folder_path": temp_dir,
                "is_active": True,
                "move_processed": False,
            },
            headers=headers_a,
        )
        assert create_resp.status_code == 201
        folder_id = create_resp.json()["id"]

        # User A scans the folder
        scan_resp = client.post(
            f"/api/watched-folders/{folder_id}/scan",
            headers=headers_a,
        )
        assert scan_resp.status_code == 200
        assert scan_resp.json()["processed_count"] >= 1

        # User A lists documents -> sees document
        docs_a = client.get("/api/documents", headers=headers_a).json()
        assert docs_a["total"] >= 1
        assert any(d["original_filename"] == "owner_a_invoice.txt" for d in docs_a["items"])
        assert all(d["user_id"] == user_a_id for d in docs_a["items"])

        # User B lists documents -> sees 0 documents
        docs_b = client.get("/api/documents", headers=headers_b).json()
        assert docs_b["total"] == 0
        assert docs_b["items"] == []

        # User B dashboard analytics -> shows 0
        analytics_b = client.get("/api/analytics", headers=headers_b).json()
        assert analytics_b["summary"]["total"] == 0

    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)
