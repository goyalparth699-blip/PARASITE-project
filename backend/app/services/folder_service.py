"""
PARASITE Backend — Watched Folder Service Layer
================================================
Handles CRUD operations and state tracking for monitored filesystem folders.
Ensures persistent storage and multi-folder Watchdog observer sync.
"""

import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Sequence

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.watched_folder import WatchedFolder
from app.schemas.watched_folder import WatchedFolderCreate, WatchedFolderUpdate
from app.services import storage_service


def _ensure_allowed_folder_path(resolved_path: str) -> str:
    """In production/restricted mode, constrain watched folders inside storage_root."""
    if not settings.should_restrict_watched_folders:
        return resolved_path

    storage_root = storage_service.get_storage_root().resolve()
    candidate = Path(resolved_path).resolve()
    try:
        candidate.relative_to(storage_root)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "In production mode, watched folders must reside inside the configured "
                "storage directory (e.g. 'storage/incoming' or a subfolder)."
            ),
        )
    return str(candidate)


def list_watched_folders(
    db: Session,
    user_id: uuid.UUID | None = None,
) -> Sequence[WatchedFolder]:
    """Retrieve watched folders for a specific user (or all if user_id is None)."""
    stmt = select(WatchedFolder)
    if user_id is not None:
        stmt = stmt.where(WatchedFolder.user_id == user_id)
    stmt = stmt.order_by(WatchedFolder.created_at.asc())
    return list(db.execute(stmt).scalars().all())


def get_watched_folder_by_id(
    db: Session,
    folder_id: uuid.UUID,
    user_id: uuid.UUID | None = None,
) -> WatchedFolder:
    """Retrieve a single watched folder by UUID, verifying user ownership if supplied."""
    stmt = select(WatchedFolder).where(WatchedFolder.id == folder_id)
    if user_id is not None:
        stmt = stmt.where(WatchedFolder.user_id == user_id)
    folder = db.execute(stmt).scalars().first()
    if not folder:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Watched folder with ID '{folder_id}' not found.",
        )
    return folder


def normalize_folder_path(raw_path: str) -> str:
    """Safely clean, unquote, and normalize a folder path.

    - Strips whitespace
    - Strips surrounding quotes (single and double quotes)
    - Unescapes shell spaces (e.g. sample\\ data -> sample data)
    - Expands user home directory (e.g. ~/Documents)
    - If path is absolute, normalizes without prepending current working directory
    - If path is relative, resolves relative to backend root/storage directory
    - Removes trailing slashes (preserves root '/')
    """
    if not raw_path:
        return ""
    cleaned = raw_path.strip()

    # Iteratively strip enclosing quotes and trim inside
    while (cleaned.startswith("'") and cleaned.endswith("'")) or (
        cleaned.startswith('"') and cleaned.endswith('"')
    ):
        cleaned = cleaned[1:-1].strip()

    cleaned = cleaned.strip("'\"").strip()
    cleaned = cleaned.replace(r"\ ", " ")
    cleaned = os.path.expanduser(cleaned)

    path_obj = Path(cleaned)
    if path_obj.is_absolute():
        return os.path.normpath(str(path_obj))
    else:
        storage_root = storage_service.get_storage_root()
        candidate = (storage_root.parent / cleaned).resolve()
        return os.path.normpath(str(candidate))


def create_watched_folder(
    db: Session,
    payload: WatchedFolderCreate,
    user_id: uuid.UUID | None = None,
) -> WatchedFolder:
    """Add a new monitored folder owned by the authenticated user."""
    resolved_path = normalize_folder_path(payload.folder_path)
    if not resolved_path:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A valid folder path must be provided.",
        )

    resolved_path = _ensure_allowed_folder_path(resolved_path)

    # Check for duplicate path for this specific user
    stmt = select(WatchedFolder).where(WatchedFolder.folder_path == resolved_path)
    if user_id is not None:
        stmt = stmt.where(WatchedFolder.user_id == user_id)
    existing = db.execute(stmt).scalars().first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Folder path '{resolved_path}' is already being monitored.",
        )

    # Ensure target directory exists on disk
    try:
        os.makedirs(resolved_path, exist_ok=True)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot create or access directory path: {exc}",
        )

    folder = WatchedFolder(
        user_id=user_id,
        name=payload.name.strip(),
        folder_path=resolved_path,
        is_active=payload.is_active,
        process_automatically=payload.process_automatically,
        move_processed=payload.move_processed,
        detect_duplicates=payload.detect_duplicates,
        run_ocr=payload.run_ocr,
        run_ai=payload.run_ai,
        require_review=payload.require_review,
        status="active" if payload.is_active else "paused",
    )
    db.add(folder)
    db.commit()
    db.refresh(folder)
    return folder


def update_watched_folder(
    db: Session,
    folder_id: uuid.UUID,
    payload: WatchedFolderUpdate,
    user_id: uuid.UUID | None = None,
) -> WatchedFolder:
    """Update options or toggle active status of a monitored folder."""
    folder = get_watched_folder_by_id(db, folder_id, user_id=user_id)

    updates = payload.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(folder, k, v)

    if "is_active" in updates:
        folder.status = "active" if updates["is_active"] else "paused"

    db.commit()
    db.refresh(folder)
    return folder


def delete_watched_folder(
    db: Session,
    folder_id: uuid.UUID,
    user_id: uuid.UUID | None = None,
) -> None:
    """Delete a monitored folder configuration."""
    folder = get_watched_folder_by_id(db, folder_id, user_id=user_id)
    db.delete(folder)
    db.commit()


def record_folder_activity(db: Session, folder_path: str, count: int = 1) -> None:
    """Increment processed count and record timestamp for a folder."""
    stmt = select(WatchedFolder).where(WatchedFolder.folder_path == folder_path)
    folder = db.execute(stmt).scalars().first()
    if folder:
        folder.processed_count += count
        folder.last_activity_at = datetime.now(timezone.utc)
        db.commit()
