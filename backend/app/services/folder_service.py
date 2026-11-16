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

from app.models.watched_folder import WatchedFolder
from app.schemas.watched_folder import WatchedFolderCreate, WatchedFolderUpdate
from app.services import storage_service


def seed_default_folder(db: Session) -> WatchedFolder:
    """Ensure at least the default incoming storage folder is present."""
    root = storage_service.get_storage_root()
    incoming_dir = str(root / "incoming")

    stmt = select(WatchedFolder).where(WatchedFolder.folder_path == incoming_dir)
    existing = db.execute(stmt).scalars().first()
    if existing:
        return existing

    folder = WatchedFolder(
        name="Default Incoming Folder",
        folder_path=incoming_dir,
        is_active=True,
        process_automatically=True,
        move_processed=True,
        detect_duplicates=True,
        run_ocr=True,
        run_ai=True,
        require_review=True,
        status="active",
    )
    db.add(folder)
    db.commit()
    db.refresh(folder)
    return folder


def list_watched_folders(db: Session) -> Sequence[WatchedFolder]:
    """Retrieve all watched folders, seeding default if empty."""
    stmt = select(WatchedFolder).order_by(WatchedFolder.created_at.asc())
    folders = list(db.execute(stmt).scalars().all())
    if not folders:
        default_folder = seed_default_folder(db)
        folders = [default_folder]
    return folders


def get_watched_folder_by_id(db: Session, folder_id: uuid.UUID) -> WatchedFolder:
    """Retrieve a single watched folder by UUID."""
    stmt = select(WatchedFolder).where(WatchedFolder.id == folder_id)
    folder = db.execute(stmt).scalars().first()
    if not folder:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Watched folder with ID '{folder_id}' not found.",
        )
    return folder


def create_watched_folder(db: Session, payload: WatchedFolderCreate) -> WatchedFolder:
    """Add a new monitored folder."""
    # Expand user directory e.g. ~/Downloads
    raw_path = os.path.expanduser(payload.folder_path.strip())
    resolved_path = str(Path(raw_path).resolve())

    # Check for duplicate path
    stmt = select(WatchedFolder).where(WatchedFolder.folder_path == resolved_path)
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
) -> WatchedFolder:
    """Update options or toggle active status of a monitored folder."""
    folder = get_watched_folder_by_id(db, folder_id)

    updates = payload.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(folder, k, v)

    if "is_active" in updates:
        folder.status = "active" if updates["is_active"] else "paused"

    db.commit()
    db.refresh(folder)
    return folder


def delete_watched_folder(db: Session, folder_id: uuid.UUID) -> None:
    """Delete a monitored folder configuration."""
    folder = get_watched_folder_by_id(db, folder_id)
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
