"""
PARASITE Backend — Watched Folder Path Normalization Tests
==========================================================
Tests verifying that user-entered paths (absolute, quoted, shell-escaped,
trailing spaces/slashes) are normalized cleanly without prepending
current working directory, without quotes, and without trailing slashes.
"""

import os
import uuid
from pathlib import Path
from fastapi.testclient import TestClient

from app.main import app
from app.services.folder_service import normalize_folder_path
from app.db.session import SessionLocal
from app.models.watched_folder import WatchedFolder

client = TestClient(app)


def test_normalize_folder_path_unit():
    """Unit test for normalize_folder_path handling all input variations."""
    cases = [
        ("'/Users/parthgoyal/Documents/sample data '", "/Users/parthgoyal/Documents/sample data"),
        ('"/Users/parthgoyal/Documents/sample data"', "/Users/parthgoyal/Documents/sample data"),
        ("/Users/parthgoyal/Documents/sample data/", "/Users/parthgoyal/Documents/sample data"),
        ("/Users/parthgoyal/Documents/sample data", "/Users/parthgoyal/Documents/sample data"),
        (r"/Users/parthgoyal/Documents/sample\ data", "/Users/parthgoyal/Documents/sample data"),
    ]
    for raw, expected in cases:
        assert normalize_folder_path(raw) == expected


def test_api_watched_folder_creation_normalizes_path():
    """Integration test: API POST /api/watched-folders stores exact clean absolute path."""
    uid = uuid.uuid4().hex[:8]
    email = f"path_norm_{uid}@parasite.local"
    reg_resp = client.post(
        "/api/auth/register",
        json={"email": email, "password": "Password123!", "display_name": "Path Norm User"},
    )
    assert reg_resp.status_code == 201
    token = reg_resp.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Test creating folder with single quotes and trailing space inside quotes
    test_dir = f"/tmp/test_norm_dir_{uid}"
    os.makedirs(test_dir, exist_ok=True)
    raw_input_path = f"'{test_dir} '"
    create_resp = client.post(
        "/api/watched-folders",
        json={
            "name": "Normalized Sample Folder",
            "folder_path": raw_input_path,
            "process_automatically": False,
        },
        headers=headers,
    )
    assert create_resp.status_code == 201
    folder_data = create_resp.json()

    # Must be EXACTLY clean absolute path
    expected_path = test_dir
    assert folder_data["folder_path"] == expected_path
    assert not folder_data["folder_path"].startswith("'/")
    assert "backend" not in folder_data["folder_path"]

    # Verify DB directly
    db = SessionLocal()
    db_folder = db.query(WatchedFolder).filter(WatchedFolder.id == folder_data["id"]).first()
    assert db_folder is not None
    assert db_folder.folder_path == expected_path
    db.close()

    # Clean up test dir
    if os.path.exists(test_dir):
        os.rmdir(test_dir)
