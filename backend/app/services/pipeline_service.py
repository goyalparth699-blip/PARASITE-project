"""
PARASITE Backend — Document Pipeline Service
=============================================
Orchestrates both Phase II deterministic intake and Phase III intelligent processing:
INPUT → VALIDATE → HASH → DUPLICATE CHECK → TEXT EXTRACTION → OCR (IF NEEDED)
→ NORMALIZATION → AI CLASSIFICATION → STRUCTURED FIELD EXTRACTION
→ SCHEMA VALIDATION & SCORING → DETERMINISTIC NAMING & ORGANIZATION → AUDIT LOGGING
"""

import uuid
from pathlib import Path
from typing import Optional, Tuple

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.document import Document, DocumentStatus
from app.services import (
    ai_service,
    extraction_service,
    log_service,
    normalization_service,
    schema_validation_service,
    storage_service,
)


def infer_deterministic_category(filename: str) -> str:
    """Infer an initial organization category from filename heuristics."""
    lower = filename.lower()
    if any(k in lower for k in ["invoice", "inv", "bill", "receipt", "payment"]):
        return "Invoices"
    elif any(k in lower for k in ["cert", "diploma", "degree", "award"]):
        return "Certificates"
    elif any(k in lower for k in ["report", "analysis", "summary", "audit", "quarterly", "graph"]):
        return "Reports"
    elif any(k in lower for k in ["application", "resume", "cv", "candidate", "form"]):
        return "Applications"
    elif any(k in lower for k in ["id", "passport", "license", "pan", "aadhar"]):
        return "Identity"
    return "Other"


def normalize_category_name(category: str) -> str:
    """Standardize category to pluralized category folder name."""
    c = category.strip().capitalize()
    if c in ("Invoice", "Invoices"):
        return "Invoices"
    elif c in ("Certificate", "Certificates"):
        return "Certificates"
    elif c in ("Report", "Reports"):
        return "Reports"
    elif c in ("Application", "Applications"):
        return "Applications"
    elif c in ("Identity", "Id"):
        return "Identity"
    return "Other"


def process_uploaded_bytes(
    db: Session,
    file_bytes: bytes,
    original_filename: str,
    explicit_category: Optional[str] = None,
    user_id: Optional[uuid.UUID] = None,
) -> Tuple[Document, bool, Optional[uuid.UUID]]:
    """Execute the complete deterministic and intelligent pipeline for uploaded document bytes.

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

    # 3. Duplicate Detection (scoped to current user's workspace)
    stmt = (
        select(Document)
        .where(Document.sha256_hash == sha256_hash)
        .where(Document.status.in_(["processed", "pending", "review_required"]))
    )
    if user_id is not None:
        stmt = stmt.where(Document.user_id == user_id)
    stmt = stmt.order_by(Document.created_at.asc())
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
            user_id=user_id,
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
    orig_abs_path = root / "original" / stored_name

    # 5. Deterministic Category Baseline (80% deterministic philosophy)
    inferred_cat = explicit_category or infer_deterministic_category(original_filename)

    # 6. Text Extraction (Digital PDF, DOCX, TXT) with OCR Fallback
    extraction_res = extraction_service.extract_text_from_bytes(
        file_bytes, clean_filename, detected_mime
    )
    extracted_text = extraction_res.text
    normalized_text = normalization_service.clean_text(extracted_text)

    # 7. AI Classification & Field Extraction (20% AI philosophy)
    # If substantial text exists, consult AI; otherwise rely on deterministic heuristics
    if normalized_text and len(normalized_text.strip()) >= 20:
        ai_result = ai_service.analyze_document_text(normalized_text)
    else:
        # Fall back gracefully without network latency for stubs/empty files
        ai_result = ai_service._deterministic_fallback(
            f"{original_filename}\n{normalized_text}"
        )

    # Reconcile category: if deterministic rule has high confidence match from filename, align category
    resolved_category = inferred_cat if inferred_cat != "Other" else normalize_category_name(ai_result.document_type)

    # 8. Schema Validation & Confidence Scoring
    validation_res = schema_validation_service.validate_and_score(
        document_type=ai_result.document_type,
        extracted_fields=ai_result.fields,
        ai_confidence=ai_result.confidence,
    )

    # 9. Deterministic Naming & Organization
    extracted_id = (
        validation_res.cleaned_fields.get("invoice_number")
        or validation_res.cleaned_fields.get("document_id_number")
        or None
    )
    det_name = storage_service.generate_deterministic_filename(
        original_filename, resolved_category, sha256_hash, identifier=extracted_id
    )
    organized_rel_path = storage_service.organize_file(
        orig_abs_path,
        resolved_category,
        det_name,
        is_duplicate=False,
    )

    # Combine extracted metadata payload
    metadata_payload = {
        "summary": ai_result.summary,
        "classification_source": ai_result.source,
        "extraction_method": extraction_res.method,
        "fields": validation_res.cleaned_fields,
    }
    if validation_res.validation_errors:
        metadata_payload["validation_errors"] = validation_res.validation_errors

    # Map status
    final_status = DocumentStatus.PROCESSED if validation_res.status == "processed" else DocumentStatus.REVIEW_REQUIRED

    doc = Document(
        user_id=user_id,
        original_filename=original_filename,
        stored_filename=det_name,
        file_path=organized_rel_path,
        mime_type=detected_mime,
        document_type=resolved_category,
        file_size_bytes=file_size,
        sha256_hash=sha256_hash,
        confidence_score=validation_res.confidence_score,
        extracted_text=normalized_text[:10000] if normalized_text else None,
        extracted_metadata=metadata_payload,
        status=final_status,
        error_detail="; ".join(validation_res.validation_errors) if validation_res.validation_errors else None,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    # Record complete audit lifecycle logs
    log_service.record_log(db, doc.id, "intake", "info", f"File intake completed: {original_filename} ({file_size} bytes)")
    log_service.record_log(db, doc.id, "validation", "success", f"File structure validated ({detected_mime})")
    log_service.record_log(db, doc.id, "hashing", "info", f"Calculated SHA-256 hash: {sha256_hash}")
    log_service.record_log(db, doc.id, "duplicate_check", "success", "No duplicate document found in database.")

    # Extraction log
    extract_msg = f"Extracted {extraction_res.char_count} characters using {extraction_res.method} engine."
    if extraction_res.had_ocr_fallback:
        extract_msg += " (OCR fallback triggered)."
    log_service.record_log(db, doc.id, "text_extraction", "success" if extraction_res.char_count > 0 else "info", extract_msg)

    # AI log
    log_service.record_log(
        db,
        doc.id,
        "ai_analysis",
        "success",
        f"Classified as '{resolved_category}' (AI confidence {ai_result.confidence:.2f}) via {ai_result.source}.",
    )

    # Validation log
    val_status = "success" if validation_res.is_valid else "warning"
    val_msg = f"Schema validation completed (composite score: {validation_res.confidence_score:.2f})."
    if validation_res.validation_errors:
        val_msg += f" Notice: {'; '.join(validation_res.validation_errors)}"
    log_service.record_log(db, doc.id, "schema_validation", val_status, val_msg)

    # Organization & Completion logs
    log_service.record_log(db, doc.id, "naming", "info", f"Generated deterministic name: {det_name}")
    log_service.record_log(db, doc.id, "organization", "success", f"Organized into category '{resolved_category}' at {organized_rel_path}")
    log_service.record_log(
        db,
        doc.id,
        "completion",
        "success" if final_status == DocumentStatus.PROCESSED else "warning",
        f"Pipeline completed with final status '{final_status}'.",
    )

    return doc, False, None


def retry_document(db: Session, document_id: uuid.UUID) -> Document:
    """Re-runs the extraction and AI classification pipeline on an existing document."""
    doc = db.get(Document, document_id)
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document '{document_id}' not found.",
        )

    root = storage_service.get_storage_root()
    target_path = None
    if doc.file_path:
        cand = (root.parent / doc.file_path).resolve()
        if cand.exists() and cand.is_file():
            target_path = cand

    if not target_path and doc.stored_filename:
        cand = (root / "original" / doc.stored_filename).resolve()
        if cand.exists() and cand.is_file():
            target_path = cand

    if not target_path or not target_path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Original document file could not be located on the server filesystem.",
        )

    with open(target_path, "rb") as f:
        file_bytes = f.read()

    clean_filename = storage_service.sanitize_filename(doc.original_filename)
    detected_mime = doc.mime_type or "application/octet-stream"

    # Re-extract
    extraction_res = extraction_service.extract_text_from_bytes(
        file_bytes, clean_filename, detected_mime
    )
    normalized_text = normalization_service.clean_text(extraction_res.text)

    # Re-classify
    if normalized_text and len(normalized_text.strip()) >= 20:
        ai_result = ai_service.analyze_document_text(normalized_text)
    else:
        ai_result = ai_service._deterministic_fallback(
            f"{doc.original_filename}\n{normalized_text}"
        )

    inferred_cat = infer_deterministic_category(doc.original_filename)
    resolved_category = inferred_cat if inferred_cat != "Other" else normalize_category_name(ai_result.document_type)

    validation_res = schema_validation_service.validate_and_score(
        document_type=ai_result.document_type,
        extracted_fields=ai_result.fields,
        ai_confidence=ai_result.confidence,
    )

    metadata_payload = {
        "summary": ai_result.summary,
        "classification_source": ai_result.source,
        "extraction_method": extraction_res.method,
        "fields": validation_res.cleaned_fields,
    }
    if validation_res.validation_errors:
        metadata_payload["validation_errors"] = validation_res.validation_errors

    final_status = DocumentStatus.PROCESSED if validation_res.status == "processed" else DocumentStatus.REVIEW_REQUIRED

    doc.document_type = resolved_category
    doc.confidence_score = validation_res.confidence_score
    doc.extracted_text = normalized_text[:10000] if normalized_text else None
    doc.extracted_metadata = metadata_payload
    doc.status = final_status
    doc.error_detail = "; ".join(validation_res.validation_errors) if validation_res.validation_errors else None

    log_service.record_log(
        db,
        doc.id,
        "retry",
        "info",
        f"Manual document re-processing executed (status: {final_status}).",
    )

    db.commit()
    db.refresh(doc)
    return doc


def approve_document(db: Session, document_id: uuid.UUID) -> Document:
    """Manually mark a document as approved/processed."""
    doc = db.get(Document, document_id)
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document '{document_id}' not found.",
        )

    doc.status = DocumentStatus.PROCESSED
    doc.error_detail = None
    log_service.record_log(
        db,
        doc.id,
        "approval",
        "success",
        "Document was manually reviewed and approved by user.",
    )
    db.commit()
    db.refresh(doc)
    return doc

