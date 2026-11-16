# PARASITE — Functional Requirements & Phase Execution Scope
**Covers Phase 1, Phase 2, and Phase 3 Delivery**

---

## 1. Project Purpose

PARASITE (Process Automation & Recognition System for Intelligent Task Execution) is an intelligent document automation platform designed to ingest, validate, deduplicate, categorize, extract, and organize business and personal documents.

---

## 2. Phase Delivery Matrix

| Phase | Title | Scope | Status | Acceptance Criteria |
|---|---|---|---|---|
| **Phase 1** | Foundation & Web Dashboard | Next.js dark UI, FastAPI, PostgreSQL persistence, CRUD endpoints | **COMPLETED** | Verified with 21 unit tests & live PostgreSQL tests |
| **Phase 2** | Core Intake & Deterministic Automation | Drag-and-drop upload, size limits (25MB), magic byte validation, SHA-256 deduplication, deterministic naming & directory organization, Watchdog folder monitoring, audit logging | **COMPLETED** | Verified with 16 automated tests & live PostgreSQL tests |
| **Phase 3** | Intelligent Processing & Local AI | Multi-format text extraction (PDF, DOCX, TXT), Tesseract OCR fallback, text normalization, Ollama Qwen 3.5 LLM classification, schema validation & composite confidence scoring | **COMPLETED** | Verified with 15 automated tests |

---

## 3. Phase 2 Acceptance Criteria (Verified)

- [x] **P2-01: File Intake Architecture**: Multi-part file upload endpoint `POST /api/documents/upload` and drag-and-drop upload modal in web UI.
- [x] **P2-02: File Validation**: Enforces 25MB maximum size, magic byte verification (PDF, PNG, JPG, TIFF, DOCX, TXT), and rejects dangerous executable/script extensions.
- [x] **P2-03: Security & Sanitization**: Filenames are sanitized via `storage_service.sanitize_filename` defeating path traversal attacks (`../../`). Download endpoint enforces storage root containment.
- [x] **P2-04: Storage Hierarchy**: Files organized into `storage/original/`, `storage/incoming/`, `storage/duplicates/`, and `storage/organized/<Category>/`.
- [x] **P2-05: SHA-256 Hashing**: Cryptographic hash generated over raw file bytes and indexed in PostgreSQL `documents.sha256_hash`.
- [x] **P2-06: Duplicate Detection**: Identical SHA-256 matches are flagged with `status="duplicate"`, linked to `duplicate_of_id`, and preserved in `storage/duplicates/` without duplicate processing.
- [x] **P2-07: Deterministic Naming**: Timestamped, categorized, and sanitized deterministic filenames generated (`<Category>_YYYYMMDD_HHMMSS_<hash8>_<original>`).
- [x] **P2-08: Automatic Folder Organization**: Files sorted into categorized directories (`Invoices`, `Certificates`, `Reports`, `Applications`, `Identity`, `Other`).
- [x] **P2-09: Incoming Folder Watcher**: Background Watchdog monitoring thread on `storage/incoming` with stability checks, auto-pipeline trigger, and cleanup.
- [x] **P2-10: Processing Audit Logging**: Every processing stage (`intake`, `validation`, `hashing`, `duplicate_check`, `naming`, `organization`, `completion`) recorded in `processing_logs` table.
- [x] **P2-11: UI Upload Modal & History**: Drag-and-drop upload modal with progress, duplicate alert banner, file download links, and log timeline.
- [x] **P2-12: Automation Controls View**: Real-time Watcher monitoring page (`/automations`) with live Start / Stop watcher controls and directory path display.
- [x] **P2-13: Activity Logs Page**: Real-time global audit trail (`/logs`) with status, stage, and keyword filtering.

---

## 4. Phase 3 Acceptance Criteria (Verified)

- [x] **P3-01: Multi-Format Text Extraction**: Extracts digital text from plain text (`.txt`), Word (`.docx`), and digital PDFs (`.pdf` via `pypdf`).
- [x] **P3-02: Tesseract OCR Integration**: OCR fallback using `pytesseract` and Pillow for scanned PDFs (embedded images) and standalone image formats (PNG, JPG, TIFF).
- [x] **P3-03: Text Normalization**: Unicode NFKC normalization, unprintable control character removal, whitespace and newline compaction.
- [x] **P3-04: Local LLM Engine**: Connected to local Ollama (`http://localhost:11434`) running `hf.co/SulphurAI/Sulphur-2-base:latest` (Qwen 3.5 9.2B) with JSON formatting.
- [x] **P3-05: Document Classification**: AI prompt categorizing documents into `Invoice`, `Certificate`, `Report`, `Application`, `Identity`, `Other`.
- [x] **P3-06: Structured Field Extraction**: Extracts key-value metadata fields (vendor, invoice number, dates, amounts, recipient names, titles).
- [x] **P3-07: Schema Validation**: Enforces document-type specific required fields and valid formats.
- [x] **P3-08: Composite Confidence Scoring**: Calculates score based on AI certainty (50%), required field completeness (35%), and format integrity (15%). Score $< 0.60$ flags document as `review_required`.
- [x] **P3-09: Deterministic Fallback**: Graceful degradation to deterministic regex/keyword parser when Ollama is unavailable, guaranteeing 100% operational reliability.
- [x] **P3-10: Pipeline Orchestration**: Extraction, OCR, normalization, AI classification, schema validation, and storage routing unified into `pipeline_service.process_uploaded_bytes`.
- [x] **P3-11: Document Detail Intelligence UI**: Extracted text viewer, structured fields key-value cards, and confidence bar integrated into `/documents/[id]`.
- [x] **P3-12: Full Automated Test Suite**: 15 Phase III tests covering extraction, OCR, AI fallback, schema validation, and end-to-end processing.
