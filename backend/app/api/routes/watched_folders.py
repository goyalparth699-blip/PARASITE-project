"""
PARASITE Backend — Watched Folders API Routes
==============================================
Endpoints for managing monitored directories, starting/stopping observers,
and triggering manual scans.
"""

import logging
import os
import uuid
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db.session import SessionLocal, get_db
from app.models.user import User
from app.api.auth_deps import get_current_user

logger = logging.getLogger("parasite.watched_folders")
from app.schemas.watched_folder import (
    WatchedFolderCreate,
    WatchedFolderResponse,
    WatchedFolderUpdate,
)
from app.services import folder_service, pipeline_service, watcher_service

router = APIRouter(prefix="/watched-folders", tags=["Watched Folders"])


@router.get(
    "",
    response_model=list[WatchedFolderResponse],
    summary="List all monitored folders for the current user",
    description="Returns all registered monitored folders for the authenticated user.",
)
def list_folders(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[WatchedFolderResponse]:
    folders = folder_service.list_watched_folders(db, user_id=current_user.id)
    return [WatchedFolderResponse.model_validate(f) for f in folders]


def _execute_folder_scan(db: Session, folder, user_id: uuid.UUID) -> list[str]:
    """Ingest and process all valid files currently sitting in a watched folder."""
    folder_path = Path(folder.folder_path)
    if not folder_path.exists():
        return []

    from app.services import storage_service
    storage_incoming = str((storage_service.get_storage_root() / "incoming").resolve())

    processed_files = []
    for file_path in folder_path.iterdir():
        if file_path.is_file() and not file_path.name.startswith("."):
            try:
                with open(file_path, "rb") as f:
                    file_bytes = f.read()
                if len(file_bytes) > 0:
                    pipeline_service.process_uploaded_bytes(
                        db=db,
                        file_bytes=file_bytes,
                        original_filename=file_path.name,
                        user_id=user_id,
                        detect_duplicates=folder.detect_duplicates,
                        enable_ocr=folder.run_ocr,
                        enable_ai=folder.run_ai,
                    )
                    processed_files.append(file_path.name)
                    # Only remove if inside internal staging drop directory
                    if str(file_path.resolve()).startswith(storage_incoming):
                        try:
                            os.remove(file_path)
                        except OSError:
                            pass
            except Exception as e:
                db.rollback()

    if processed_files:
        folder_service.record_folder_activity(db, str(folder_path), count=len(processed_files))

    return processed_files


def _background_folder_scan(folder_id: uuid.UUID, user_id: uuid.UUID) -> None:
    """Run initial folder scan in background so HTTP response returns immediately without timing out."""
    db = SessionLocal()
    try:
        folder = folder_service.get_watched_folder_by_id(db, folder_id, user_id=user_id)
        _execute_folder_scan(db, folder, user_id)
    except Exception as exc:
        logger.warning(f"Background folder scan error for folder {folder_id}: {exc}")
    finally:
        db.close()


@router.post(
    "",
    response_model=WatchedFolderResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new watched folder",
    description="Adds a new directory to the user's monitored list and activates monitoring if enabled.",
)
def create_folder(
    payload: WatchedFolderCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> WatchedFolderResponse:
    folder = folder_service.create_watched_folder(db, payload, user_id=current_user.id)
    # Always ensure watcher is running and observing this folder
    watcher_service.start_watcher()

    # If folder is active and set to auto-process, immediately scan existing files in background
    if folder.process_automatically and folder.is_active:
        background_tasks.add_task(_background_folder_scan, folder.id, current_user.id)

    return WatchedFolderResponse.model_validate(folder)


@router.get(
    "/{folder_id}",
    response_model=WatchedFolderResponse,
    summary="Get a monitored folder by ID",
    description="Retrieves a single watched folder by UUID. Only accessible by the owner.",
)
def get_folder(
    folder_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> WatchedFolderResponse:
    folder = folder_service.get_watched_folder_by_id(db, folder_id, user_id=current_user.id)
    return WatchedFolderResponse.model_validate(folder)


@router.patch(
    "/{folder_id}",
    response_model=WatchedFolderResponse,
    summary="Update watched folder settings",
    description="Modifies processing preferences or toggles active monitoring for a user folder.",
)
def update_folder(
    folder_id: uuid.UUID,
    payload: WatchedFolderUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> WatchedFolderResponse:
    folder = folder_service.update_watched_folder(
        db, folder_id, payload, user_id=current_user.id
    )
    watcher_service.start_watcher()
    return WatchedFolderResponse.model_validate(folder)


@router.delete(
    "/{folder_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove a watched folder",
    description="Stops monitoring and deletes the user's watched folder registration.",
)
def delete_folder(
    folder_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> None:
    folder_service.delete_watched_folder(db, folder_id, user_id=current_user.id)
    watcher_service.start_watcher()


@router.post(
    "/{folder_id}/scan",
    summary="Scan watched folder immediately",
    description="Manually triggers immediate ingestion of all files in this watched folder for current user.",
)
def scan_folder(
    folder_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, object]:
    folder = folder_service.get_watched_folder_by_id(db, folder_id, user_id=current_user.id)
    folder_path = Path(folder.folder_path)

    if not folder_path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Directory '{folder.folder_path}' does not exist on disk.",
        )

    processed_files = _execute_folder_scan(db, folder, current_user.id)

    return {
        "folder": folder.name,
        "processed_count": len(processed_files),
        "files": processed_files,
    }
