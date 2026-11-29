"""
PARASITE Backend — Multi-Folder Watcher Service
================================================
Filesystem monitoring using watchdog across all configured Watched Folders.
Supports multi-folder observers, stability checks, and automatic pipeline intake.
"""

import logging
import os
import time
import uuid
from pathlib import Path
from typing import Optional

from watchdog.events import FileSystemEvent, FileSystemEventHandler
from watchdog.observers import Observer

from app.db.session import SessionLocal
from app.services import folder_service, pipeline_service, storage_service

logger = logging.getLogger("parasite.watcher")

_observer: Optional[Observer] = None
_watched_paths: set[str] = set()


class MultiFolderEventHandler(FileSystemEventHandler):
    """Handles file events for any configured watched folder."""

    def __init__(
        self,
        folder_path: str,
        user_id: Optional[uuid.UUID] = None,
        detect_duplicates: Optional[bool] = None,
        run_ocr: Optional[bool] = None,
        run_ai: Optional[bool] = None,
    ):
        super().__init__()
        self.folder_path = folder_path
        self.user_id = user_id
        self.detect_duplicates = detect_duplicates
        self.run_ocr = run_ocr
        self.run_ai = run_ai

    def on_created(self, event: FileSystemEvent) -> None:
        if event.is_directory:
            return
        self._handle_file(Path(event.src_path))

    def on_moved(self, event: FileSystemEvent) -> None:
        if event.is_directory:
            return
        self._handle_file(Path(event.dest_path))

    def _handle_file(self, file_path: Path) -> None:
        filename = file_path.name

        # Ignore hidden, temporary, or download-in-progress files
        if filename.startswith(".") or filename.endswith((".tmp", ".crdownload", ".part", ".swp")):
            return

        # Give small files a moment to stabilize
        time.sleep(0.5)

        if not file_path.exists():
            return

        logger.info(f"Detected incoming document in {self.folder_path}: {filename}")

        try:
            # Wait for file write to complete (stability check)
            prev_size = -1
            for _ in range(10):
                if not file_path.exists():
                    return
                current_size = file_path.stat().st_size
                if current_size == prev_size and current_size > 0:
                    break
                prev_size = current_size
                time.sleep(0.2)

            with open(file_path, "rb") as f:
                file_bytes = f.read()

            if len(file_bytes) == 0:
                logger.warning(f"Skipping empty file: {filename}")
                return

            db = SessionLocal()
            try:
                doc, is_dup, _ = pipeline_service.process_uploaded_bytes(
                    db=db,
                    file_bytes=file_bytes,
                    original_filename=filename,
                    user_id=self.user_id,
                    detect_duplicates=self.detect_duplicates,
                    enable_ocr=self.run_ocr,
                    enable_ai=self.run_ai,
                )
                # Update folder metrics
                folder_service.record_folder_activity(db, str(file_path.parent))
                logger.info(
                    f"Successfully processed document: {filename} from {self.folder_path} "
                    f"(ID: {doc.id}, Duplicate: {is_dup})"
                )
            finally:
                db.close()

            # Clean up only if the file is located within internal storage/incoming
            try:
                storage_incoming = str((storage_service.get_storage_root() / "incoming").resolve())
                if str(file_path.resolve()).startswith(storage_incoming):
                    os.remove(file_path)
            except OSError as e:
                logger.warning(f"Could not remove processed staging file {file_path}: {e}")

        except Exception as e:
            logger.error(f"Error processing file {filename} in {self.folder_path}: {e}", exc_info=True)


def is_watcher_running() -> bool:
    """Check if the global filesystem observer thread is active."""
    global _observer
    return _observer is not None and _observer.is_alive()


def get_monitored_paths() -> list[str]:
    """Return all currently active observed filesystem paths."""
    return sorted(list(_watched_paths))


def start_watcher() -> bool:
    """Start or restart watching all active watched folders registered in the database."""
    global _observer, _watched_paths

    stop_watcher()

    _observer = Observer()
    _watched_paths = set()

    db = SessionLocal()
    try:
        active_folders = folder_service.list_watched_folders(db)
        for folder in active_folders:
            if not folder.is_active:
                continue

            path_obj = Path(folder.folder_path)
            try:
                path_obj.mkdir(parents=True, exist_ok=True)
                handler = MultiFolderEventHandler(
                    folder.folder_path,
                    user_id=folder.user_id,
                    detect_duplicates=folder.detect_duplicates,
                    run_ocr=folder.run_ocr,
                    run_ai=folder.run_ai,
                )
                _observer.schedule(handler, str(path_obj), recursive=False)
                _watched_paths.add(str(path_obj))
                logger.info(f"Scheduled watcher for folder: {path_obj}")
            except Exception as e:
                logger.error(f"Failed to schedule watcher for {folder.folder_path}: {e}")

        if _watched_paths:
            _observer.start()
            logger.info(f"Watcher started with {len(_watched_paths)} active folders.")
            return True
        else:
            logger.warning("No active folders found to monitor.")
            return False
    finally:
        db.close()


def stop_watcher() -> bool:
    """Stop the global background filesystem watcher."""
    global _observer, _watched_paths
    if _observer is not None:
        try:
            if _observer.is_alive():
                _observer.stop()
                _observer.join(timeout=2.0)
        except Exception as e:
            logger.warning(f"Error stopping watcher: {e}")
        finally:
            _observer = None
            _watched_paths.clear()
            logger.info("Watcher stopped.")
            return True
    return False
