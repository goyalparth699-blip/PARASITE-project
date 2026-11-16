# PARASITE — System Architecture & Design Document
**Phases I, II, and III Architecture**

---

## 1. System Overview

**PARASITE** (*Process Automation & Recognition System for Intelligent Task Execution*) is an enterprise-grade document automation platform designed to ingest, validate, deduplicate, categorize, extract, and organize business and personal documents.

```
┌────────────────────────────────────────────────────────┐
│               Client Tier: Web Browser                 │
│      Dark-themed developer UI, responsive layout       │
└───────────────────────────┬────────────────────────────┘
                            │ HTTP / JSON (Fetch API)
                            ▼
┌────────────────────────────────────────────────────────┐
│            Frontend Tier: Next.js (Port 3000)          │
│  - React 19 App Router & Turbopack                     │
│  - TypeScript (Strict Mode)                            │
│  - Tailwind CSS                                        │
│  - StatusBadges, UploadModal, Watcher Controls         │
│  - Audit log timelines, JSON metadata viewer           │
└───────────────────────────┬────────────────────────────┘
                            │ RESTful JSON API / Multipart Upload
                            ▼
┌────────────────────────────────────────────────────────┐
│            Backend Tier: FastAPI (Port 8000)           │
│  - Python 3.12                                         │
│  - Pydantic v2 validation                              │
│  - Layered Architecture: Routes → Services → DB        │
│  - Deterministic Pipeline (Storage, Hash, Watcher)     │
│  - Intelligent Pipeline (Extraction, OCR, AI, Schema)  │
└──────────────┬─────────────────────────────┬───────────┘
               │ SQLAlchemy 2.0              │ HTTP / CLI
               ▼                             ▼
┌──────────────────────────────┐ ┌───────────────────────────┐
│ Database Tier: PostgreSQL 16 │ │ Local AI & OCR Engines    │
│  - UUID & Enum types         │ │  - Ollama Qwen 3.5 9.2B   │
│  - SHA-256 Unique Indexes    │ │  - Tesseract OCR 5.5.4    │
│  - Processing Logs Relations │ │  - pypdf, python-docx     │
│  - Alembic Migrations        │ └───────────────────────────┘
└──────────────────────────────┘
```

---

## 2. Core Architectural Philosophy (80% / 20%)

PARASITE is built on a foundational engineering principle:
**80% Deterministic Automation · 20% Artificial Intelligence**

### Why this division matters (Viva / Exam Talking Point)
- Conventional software must never delegate predictable, safety-critical tasks to probabilistic AI. File hashing, path sanitization, size checking, storage hierarchy, and database transactions are 100% deterministic, testable, and auditable.
- AI is applied exclusively where semantic understanding, visual recognition, or uncertain categorization is needed: extracting unstructured invoices, recognizing scanned images via OCR, and summarizing documents into structured JSON.
- If the AI engine or Ollama server goes offline, PARASITE **does not crash**; it falls back to a deterministic regex/keyword extractor, tags the document with `review_required`, and preserves all files safely.

---

## 3. Phase II: Core Document Intake & Deterministic Automation

### 3.1 Validation & Security Layer
1. **Size Enforcement**: Configured via `settings.max_upload_size_bytes` (25 MB). Files exceeding this limit are rejected before processing.
2. **Magic Byte Verification**: Rather than trusting HTTP MIME headers, binary signatures are inspected (e.g. `%PDF-` for PDFs, `\x89PNG` for PNGs).
3. **Path Traversal Protection**: All filenames are passed through `storage_service.sanitize_filename` using `os.path.basename` and regex scrubbing to defeat traversal exploits like `../../etc/passwd`.
4. **Executable Rejection**: Dangerous extensions (`.exe`, `.sh`, `.bat`, `.dll`, `.py`, `.js`) are strictly forbidden.

### 3.2 Content-Based Deduplication (SHA-256)
- The SHA-256 cryptographic digest is calculated over raw file bytes.
- When an incoming document matches an existing hash in PostgreSQL with status in `("processed", "pending", "review_required")`:
  - It is classified as `status="duplicate"`.
  - The binary is routed to `storage/duplicates/` without re-running expensive OCR/AI pipelines.
  - An audit log entry is recorded linking the new record to `duplicate_of_id`.

### 3.3 Physical Storage Hierarchy
```
storage/
├── original/       # Byte-for-byte exact copies of ingested files
├── incoming/       # Monitored directory for Watchdog events
├── duplicates/     # Preserved copies of duplicate uploads
└── organized/      # Categorized folders with deterministic timestamped names
    ├── Invoices/
    ├── Certificates/
    ├── Reports/
    ├── Applications/
    ├── Identity/
    └── Other/
```

### 3.4 Background Filesystem Watcher (Watchdog)
- `watcher_service.py` runs a background thread observing `storage/incoming`.
- Uses stability checks (ensures file write is complete before ingestion).
- Once processed, cleans up the incoming staging file to prevent duplicate trigger loops.
- Exposes REST controls: `GET /api/watcher/status`, `POST /api/watcher/start`, `POST /api/watcher/stop`.

---

## 4. Phase III: Intelligent Document Processing & Local AI

### 4.1 Multi-Format Text Extraction
- **Digital PDFs**: Extracted via `pypdf.PdfReader`.
- **Word Documents**: Extracted via `docx.Document` (paragraphs and tables).
- **Plain Text**: Extracted with multi-encoding fallbacks (UTF-8, Latin-1, CP1252).
- **Images / Scanned Documents**: Processed via Tesseract OCR (`pytesseract`, Pillow) with automated contrast enhancement.

### 4.2 OCR Fallback Engine
When a PDF has minimal or no digital text (< 20 characters), `extraction_service` detects that the PDF is a scan, extracts embedded raster images, and triggers Tesseract OCR automatically.

### 4.3 Text Normalization Pipeline
- Unicode normalization using NFKC form.
- Strips unprintable control characters (`\x00` - `\x1f`) while preserving standard formatting (`\n`, `\t`).
- Collapses excessive blank lines and whitespace.
- Truncates context safely to prevent LLM prompt overflows.

### 4.4 Local LLM Integration (Ollama + Qwen 3.5)
- Connects to local Ollama on `http://localhost:11434` with model `hf.co/SulphurAI/Sulphur-2-base:latest`.
- Enforces strict JSON formatting (`format="json"`).
- System prompt instructs model to classify into 6 target categories (`Invoice`, `Certificate`, `Report`, `Application`, `Identity`, `Other`) and output key-value fields.

### 4.5 Schema Validation & Composite Confidence Scoring
- Validates required fields per document type (e.g., Invoices require `vendor_name`, `invoice_number`, `total_amount`).
- Calculates a composite confidence score:
  $$\text{Composite Score} = (0.50 \times \text{AI Confidence}) + (0.35 \times \text{Completeness}) + (0.15 \times \text{Format Integrity})$$
- If the score is $< 0.60$ or required fields are missing, the document is automatically set to `status="review_required"`.
- If valid and confident, it is set to `status="processed"`.

---

## 5. Database Schema & Models

### `documents` Table
- `id` (UUID, Primary Key)
- `original_filename` (String)
- `stored_filename` (String, nullable)
- `file_path` (String, nullable)
- `document_type` (String, nullable)
- `mime_type` (String, nullable)
- `file_size_bytes` (BigInteger, nullable)
- `sha256_hash` (String, indexed)
- `status` (Enum: `pending`, `processing`, `processed`, `failed`, `duplicate`, `review_required`)
- `confidence_score` (Float, nullable)
- `extracted_text` (Text, nullable)
- `extracted_metadata` (JSON, nullable)
- `error_detail` (Text, nullable)
- `created_at` (TIMESTAMPTZ, indexed)
- `updated_at` (TIMESTAMPTZ)

### `processing_logs` Table
- `id` (UUID, Primary Key)
- `document_id` (UUID, Foreign Key to `documents.id`)
- `stage` (String: `intake`, `validation`, `hashing`, `duplicate_check`, `text_extraction`, `ai_analysis`, `schema_validation`, `organization`, `completion`)
- `status` (String: `info`, `success`, `warning`, `error`, `duplicate`, `review_required`)
- `message` (Text)
- `created_at` (TIMESTAMPTZ, indexed)

---

## 6. Viva / Interview Questions & Model Answers

**Q1: Why did you use SHA-256 for duplicate detection instead of filenames or sizes?**
> *Answer:* Filenames and file sizes are easily altered without changing content, and two different documents can share identical filenames (e.g. `invoice.pdf`). SHA-256 produces a unique 256-bit cryptographic fingerprint of the document's actual byte sequence with negligible collision probability ($2^{-256}$), guaranteeing exact content duplicate detection.

**Q2: What happens if Ollama is not running or crashes during file processing?**
> *Answer:* The system implements graceful degradation. In `ai_service.py`, if Ollama times out or is unreachable, the system catches the exception and falls back to a deterministic regex/keyword parser. The document is not rejected; it is processed, flagged with `status="review_required"` and `classification_source="rule_based_fallback"`, and all events are recorded in the audit log.

**Q3: How do you handle path traversal attacks on document upload?**
> *Answer:* Filenames from user uploads or HTTP requests can contain malicious relative path segments (e.g. `../../etc/passwd`). In `storage_service.py`, all filenames are sanitized by stripping directory components using `os.path.basename` and regex scrubbing before any filesystem operation. Furthermore, the download endpoint verifies that the resolved path is strictly within the application's root storage directory.
