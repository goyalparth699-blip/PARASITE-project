"""
PARASITE Backend — Incoming Folder Watcher Service
===================================================
Filesystem monitoring using watchdog.
Detects newly arrived documents in `storage/incoming/`,
initiates the deterministic intake pipeline, and organizes them.
"""

import logging
import os
import time
from pathlib import Path
from typing import Optional

from watchdog.events import FileSystemEvent, FileSystemEventHandler
from watchdog.observers import Observer

from app.db.session import SessionLocal
from app.services import pipeline_service, storage_service

logger = logging.getLogger("parasite.watcher")

_observer: Optional[Observer] = None


class IncomingFolderHandler(FileSystemEventHandler):
    """Handles file events in the storage/incoming directory."""

    def on_created(self, event: FileSystemEvent) -> None:
        if event.is_directory:
            return
        self._handle_incoming_file(Path(event.src_path))

    def on_moved(self, event: FileSystemEvent) -> None:
        if event.is_directory:
            return
        self._handle_incoming_file(Path(event.dest_path))

    def _handle_incoming_file(self, file_path: Path) -> None:
        filename = file_path.name

        # Ignore hidden, temporary, or partially written files
        if filename.startswith(".") or filename.endswith((".tmp", ".crdownload", ".part")):
            return

        # Give small files a moment to finish writing
        time.sleep(0.5)

        if not file_path.exists():
            return

        logger.info(f"Detected incoming document: {filename}")

        # Read file safely
        try:
            # Wait for file to be completely written (size stability check)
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
                logger.warning(f"Skipping empty incoming file: {filename}")
                return

            db = SessionLocal()
            try:
                doc, is_dup, _ = pipeline_service.process_uploaded_bytes(
                    db=db,
                    file_bytes=file_bytes,
                    original_filename=filename,
                )
                logger.info(f"Successfully processed incoming document: {filename} (ID: {doc.id}, Duplicate: {is_dup})")
            finally:
                db.close()

            # Remove original file from incoming folder after successful ingestion
            try:
                os.remove(file_path)
            except OSError as e:
                logger.warning(f"Could not remove processed incoming file {file_path}: {e}")

        except Exception as e:
            logger.error(f"Error processing incoming file {filename}: {e}", exc_info=True)


def start_watcher() -> bool:
    """Start the background filesystem watcher on storage/incoming."""
    global _observer
    if _observer is not None and _observer.is_alive():
        logger.info("Watcher is already running.")
        return True

    storage_service.init_storage()
    incoming_dir = storage_service.get_storage_root() / "incoming"
    incoming_dir.mkdir(parents=True, exist_ok=True)

    event_handler = IncomingFolderHandler()
    _observer = Observer()
    _observer.schedule(event_handler, str(incoming_dir), recursive=False)
    _observer.daemon = True
    _observer.start()
    logger.info(f"Incoming folder watcher started on {incoming_dir}")
    return True


def stop_watcher() -> bool:
    """Stop the background filesystem watcher."""
    global _observer
    if _observer is not None:
        try:
            _observer.stop()
            _observer.join(timeout=3)
        finally:
            _observer = None
            logger.info("Incoming folder watcher stopped.")
    return True


def is_watcher_running() -> bool:
    """Return True if the folder watcher observer is actively running."""
    global _observer
    return _observer is not None and _observer.is_alive()


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
    print("Starting PARASITE Incoming Folder Watcher...")
    start_watcher()
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print("Stopping watcher...")
        stop_watcher()
