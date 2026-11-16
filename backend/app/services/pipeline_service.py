"""
PARASITE Backend — Document Pipeline Service
=============================================
Orchestrates the Phase II deterministic processing pipeline:
INPUT → VALIDATE → HASH → DUPLICATE CHECK → METADATA → RENAME → ORGANIZE → LOG → COMPLETED
"""

import uuid
from pathlib import Path
from typing import Optional, Tuple

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.document import Document, DocumentStatus
from app.services import log_service, storage_service


def infer_deterministic_category(filename: str) -> str:
    """Infer an initial organization category from filename heuristics."""
    lower = filename.lower()
    if any(k in lower for k in ["invoice", "inv", "bill", "receipt", "payment"]):
        return "Invoices"
    elif any(k in lower for k in ["cert", "diploma", "degree", "award"]):
        return "Certificates"
    elif any(k in lower for k in ["report", "analysis", "summary", "audit", "quarterly"]):
        return "Reports"
    elif any(k in lower for k in ["application", "resume", "cv", "candidate", "form"]):
        return "Applications"
    elif any(k in lower for k in ["id", "passport", "license", "pan", "aadhar"]):
        return "Identity"
    return "Other"


def process_uploaded_bytes(
    db: Session,
    file_bytes: bytes,
    original_filename: str,
    explicit_category: Optional[str] = None,
) -> Tuple[Document, bool, Optional[uuid.UUID]]:
    """Execute the deterministic pipeline for uploaded document bytes.

    Returns:
        (document: Document, is_duplicate: bool, duplicate_of_id: UUID | None)
    """
    file_size = len(file_bytes)

    # Sanitize filename to prevent path traversal
    clean_filename = storage_service.sanitize_filename(original_filename)

    # 1. Validation
    is_valid, detected_mime, err_msg = storage_service.validate_file(
        clean_filename, file_size, file_bytes
    )
    if not is_valid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File validation failed: {err_msg}",
        )

    # 2. SHA-256 Hashing
    sha256_hash = storage_service.calculate_sha256(file_bytes)

    # 3. Duplicate Detection
    stmt = (
        select(Document)
        .where(Document.sha256_hash == sha256_hash)
        .where(Document.status.in_(["processed", "pending", "review_required"]))
        .order_by(Document.created_at.asc())
    )
    existing = db.execute(stmt).scalars().first()

    # Create root storage directories if needed
    storage_service.init_storage()
    root = storage_service.get_storage_root()

    if existing is not None:
        # Document is a content duplicate!
        clean_name = storage_service.sanitize_filename(original_filename)
        det_name = f"DUP_{sha256_hash[:8]}_{clean_name}"
        dup_path = root / "duplicates" / det_name
        with open(dup_path, "wb") as f:
            f.write(file_bytes)

        rel_dup_path = str(dup_path.relative_to(root.parent))

        doc = Document(
            original_filename=original_filename,
            stored_filename=det_name,
            file_path=rel_dup_path,
            mime_type=detected_mime,
            document_type=existing.document_type or "Other",
            file_size_bytes=file_size,
            sha256_hash=sha256_hash,
            status=DocumentStatus.DUPLICATE,
            error_detail=f"Duplicate content matches document ID '{existing.id}' ({existing.original_filename})",
        )
        db.add(doc)
        db.commit()
        db.refresh(doc)

        # Record audit trail
        log_service.record_log(db, doc.id, "intake", "info", f"Uploaded file received: {original_filename} ({file_size} bytes)")
        log_service.record_log(db, doc.id, "validation", "success", f"Validation passed ({detected_mime})")
        log_service.record_log(db, doc.id, "hashing", "info", f"Calculated SHA-256 checksum: {sha256_hash}")
        log_service.record_log(db, doc.id, "duplicate_check", "warning", f"Duplicate detected: Identical hash to document '{existing.id}'")
        log_service.record_log(db, doc.id, "organization", "info", f"Preserved file in duplicates directory at {rel_dup_path}")

        return doc, True, existing.id

    # 4. New Document Processing
    # Save original copy
    stored_name, orig_rel_path = storage_service.save_original_file(
        file_bytes, original_filename, sha256_hash
    )

    # Determine category
    category = explicit_category or infer_deterministic_category(original_filename)

    # Generate deterministic name & organize
    det_name = storage_service.generate_deterministic_filename(
        original_filename, category, sha256_hash
    )
    organized_rel_path = storage_service.organize_file(
        root / "original" / stored_name,
        category,
        det_name,
        is_duplicate=False,
    )

    doc = Document(
        original_filename=original_filename,
        stored_filename=det_name,
        file_path=organized_rel_path,
        mime_type=detected_mime,
        document_type=category,
        file_size_bytes=file_size,
        sha256_hash=sha256_hash,
        status=DocumentStatus.PROCESSED,
        error_detail=None,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    # Record full lifecycle logs
    log_service.record_log(db, doc.id, "intake", "info", f"File intake completed: {original_filename} ({file_size} bytes)")
    log_service.record_log(db, doc.id, "validation", "success", f"File structure validated ({detected_mime})")
    log_service.record_log(db, doc.id, "hashing", "info", f"Calculated SHA-256 hash: {sha256_hash}")
    log_service.record_log(db, doc.id, "duplicate_check", "success", "No duplicate document found in database.")
    log_service.record_log(db, doc.id, "naming", "info", f"Generated deterministic name: {det_name}")
    log_service.record_log(db, doc.id, "organization", "success", f"Organized into category '{category}' at {organized_rel_path}")
    log_service.record_log(db, doc.id, "completion", "success", "Deterministic processing pipeline completed successfully.")

    return doc, False, None
