# PARASITE — Phase 1 Requirements Document
# Task ID: P1-01

---

## 1. Project Purpose

PARASITE (Process Automation & Recognition System for Intelligent Task Execution) is an intelligent document automation platform. It reduces repetitive manual document-handling work by providing a centralized, searchable document repository with a web dashboard, backend API, and persistent records.

**Target users:** Knowledge workers, operations teams, and developers who handle high volumes of documents and need organized, trackable, automated document workflows.

---

## 2. Phase 1 MVP Features

The Phase 1 MVP delivers a working full-stack application with:

| Feature | Description |
|---|---|
| Dashboard | Overview page with document summary cards and recent activity |
| Document library | Searchable, filterable list of document records |
| Document detail view | Per-document metadata and status display |
| Navigation | Sidebar with links to all planned sections |
| Backend API | FastAPI endpoints for CRUD document record operations |
| Database persistence | PostgreSQL storage for all document records |
| End-to-end flow | Create → store → retrieve → display a document record |

---

## 3. Phase 1 Explicit Exclusions

The following capabilities are **not** implemented in Phase 1:

- File upload or ingestion (uploading actual binary files)
- OCR (Tesseract, PaddleOCR, or any other engine)
- AI-based document classification
- Structured field extraction
- Automatic folder monitoring (watchdog)
- File moving or renaming automation
- SHA-256 duplicate detection workflows
- Celery / Redis background job queues
- Configurable trigger-condition-action workflows
- Advanced scheduling, notifications, or Excel reports
- Vector databases or semantic search
- Local LLM integration (Ollama)
- Production cloud deployment

---

## 4. Functional Requirements

### FR-01 Dashboard
- Display total document count, status breakdown (Pending / Processing / Processed / Failed)
- Show recent documents (last 5 by created_at)
- Empty state when no documents exist

### FR-02 Document Library
- List all document records from the database
- Support search by filename
- Support filter by status
- Display: name, type, size (if known), status, created_at
- Loading, empty, and error states

### FR-03 Document Detail
- Show all metadata for a single document
- Display status with appropriate visual indicator

### FR-04 Document Record API
- Create a record (POST /api/documents)
- List records (GET /api/documents)
- Retrieve one record (GET /api/documents/{id})
- Update status/metadata (PATCH /api/documents/{id})
- Health check (GET /health)

### FR-05 Database Persistence
- Records stored in PostgreSQL
- Records survive frontend restart, backend restart, page refresh
- Timestamps (created_at, updated_at) recorded automatically

### FR-06 Navigation
- Sidebar navigation to: Dashboard, Documents, Automations (placeholder), Activity Logs (placeholder), Settings (placeholder)
- Planned sections clearly labeled as "Coming in Phase 2/3"

---

## 5. Non-Functional Requirements

| Category | Requirement |
|---|---|
| Responsiveness | Works on desktop (1280px+) and mobile (375px+) |
| Accessibility | WCAG AA color contrast, keyboard-navigable |
| Performance | Dashboard loads in < 2 s on localhost |
| Security | Credentials in environment variables only; no secrets in code |
| Reliability | Errors displayed to user; no silent failures |
| Maintainability | TypeScript strict mode; Python type hints; clear module separation |
| Documentation | README matches the implementation |

---

## 6. Acceptance Criteria

Phase 1 is complete when:

1. `npm run dev` (frontend) and `uvicorn app.main:app --reload` (backend) both start without errors.
2. Dashboard renders with real data from the database (or a verified empty state).
3. A document record can be created via POST, retrieved via GET, and displayed in the browser.
4. Records persist after restarting both services.
5. Status update via PATCH is reflected in the UI on next load.
6. All automated backend tests pass.
7. No sample/mock data is silently shown as real data.
8. README and architecture docs are accurate and complete.

---

## 7. Document Status Values

| Status | Meaning |
|---|---|
| `pending` | Record created; no processing started |
| `processing` | Processing is actively running (Phase 2+) |
| `processed` | Processing completed successfully (Phase 2+) |
| `failed` | An error occurred during processing |

In Phase 1, only `pending` and `failed` are meaningfully reachable through the API. `processing` and `processed` are reserved for Phase 2.

---

## 8. Data Model (Phase 1)

### Document

| Field | Type | Notes |
|---|---|---|
| id | UUID | Primary key, auto-generated |
| original_filename | VARCHAR(512) | Required; original name of the file |
| document_type | VARCHAR(128) | MIME type or user-provided category |
| file_size_bytes | BIGINT | Optional; null if not known |
| status | ENUM | pending / processing / processed / failed |
| error_detail | TEXT | Optional; populated on failure |
| created_at | TIMESTAMPTZ | Set on insert |
| updated_at | TIMESTAMPTZ | Updated on every change |

---

## 9. Dependencies and Risks

| Risk | Mitigation |
|---|---|
| PostgreSQL not installed | Install via Homebrew; document exact steps |
| Node/Python version mismatch | Pinned in README; checked during setup |
| API CORS misconfiguration | Configured via environment variable |
| Frontend/backend connection failure | Clear error state shown in UI |
| Sample data presented as real | Sample data removed before integration milestone |
