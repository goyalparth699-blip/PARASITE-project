# PARASITE

**Process Automation & Recognition System for Intelligent Task Execution**

An intelligent, privacy-first, locally runnable document automation and intelligence platform across **Phase I → Phase V**. PARASITE automates document intake, cryptographic deduplication, OCR, AI classification and structured extraction, semantic vector indexing, RAG-grounded question answering, document comparison, relationship discovery, rule-based workflows, notifications, and analytics — 100% locally on your machine with zero cloud data leakage.

---

## 🌟 Core Capabilities (Phase I–V)

### 1. Document Intake & Automation Pipeline (Phase I–II)
* **Direct Web Upload & Multi-Folder Watchdog:** Upload PDFs, DOCX files, images (PNG/JPG/TIFF/BMP), and plain text via web UI or drop files into user-configured monitored folders (`Watchdog` background observers).
* **Validation & Path Security:** Enforces 25 MB size limits, magic-byte file verification, executable/script rejection, filename sanitization against path traversal, and storage-root containment.
* **User-Scoped SHA-256 Deduplication:** Computes raw byte checksums and detects duplicates strictly within the owning user's workspace, quarantining copies in `storage/duplicates/`.
* **Deterministic Naming & Organization:** Organizes processed documents cleanly under `storage/organized/<Category>/` (`Invoices`, `Certificates`, `Reports`, `Applications`, `Identity`, `Other`).
* **Processing Audit Trail:** Records stage-by-stage lifecycle logs in PostgreSQL (`processing_logs` + security `audit_events`).

### 2. Local Extraction, OCR & AI Intelligence (Phase III)
* **Multi-Format Extraction & Tesseract OCR:** Extracts digital text from PDF (`pypdf`), Word (`python-docx`), and text files; automatically triggers **Tesseract 5.5.4 OCR** for scanned PDFs and raster images when `enable_ocr` is enabled.
* **Local Ollama LLM (`qwen3:8b`):** Classifies documents into structured categories, generates concise summaries, and extracts schema-typed fields (`vendor_name`, `invoice_number`, `total_amount`, `recipient_name`, etc.) with automatic deterministic regex/keyword fallback when Ollama is offline.
* **Schema Validation & Confidence Gating:** Scores extraction completeness and format validity against the user's configured `confidence_threshold` (`UserSettings`), flagging borderline documents as `review_required` for human approval (`[Approve Document]`) or retry (`[Retry Processing]`).

### 3. Semantic Search & RAG Document Assistant (Phase IV–V)
* **PostgreSQL `pgvector` Indexing:** Automatically chunks normalized document text and generates 768-dimensional embeddings locally using Ollama `nomic-embed-text` (`document_chunks` table with `vector(768)`).
* **Semantic Search (`/documents`):** Switch between classic **Keyword** filtering (with server-side pagination) and **Semantic** similarity search (`GET /api/search`).
* **RAG Assistant (`/assistant`):** Persistent multi-conversation chat backed by `chat_conversations` and `chat_messages`, retrieving top matching user document chunks and generating grounded answers with `qwen3:8b` and clickable source document citations.

### 4. Document Comparison, Relationships, Workflows & Insights (Phase IV–V)
* **Document Comparison (`/compare`):** Side-by-side field-by-field metadata diff, normalized text similarity scoring, and AI comparison summary persisted in `document_comparisons`.
* **Auto-Discovered Relationships:** Automatically links documents sharing entities (e.g., `same_vendor`, `same_person`) in `document_relationships`, displayed inside the Document Viewer.
* **Intelligent Workflows (`/workflows`):** User-defined rules (`conditions` on document type, minimum confidence, status, MIME type → `actions` like auto-approve, require review, or apply tags) evaluated automatically on ingestion with execution history (`workflow_executions`).
* **In-App Notifications (`NotificationBell`):** Real-time notification feed respecting user notification preferences (`success`, `review`, `duplicate`, `failure`).
* **AI Pipeline Insights (`/`):** Dashboard analytics (Recharts) paired with live AI vs. rule ratios, confidence stats, top entities, and actionable pipeline recommendations (`GET /api/insights`).

---

## 🔒 Security, Authentication & Multi-User Isolation

* **Strict Workspace Isolation:** Every document, watched folder, search result, chat conversation, comparison, workflow, notification, relationship, insight, setting, and audit event is strictly scoped to `current_user.id`. New accounts always start empty with zero pre-created watched folders.
* **Bcrypt + JWT Auth:** 12-round bcrypt password hashing, HS256 JWT bearer sessions, and guarded `/api/auth/seed-demo` & `/api/auth/change-password`.
* **Google OAuth 2.0:** Implemented with authorization code flow, CSRF `state` token validation, automatic account linking by email, and URL fragment (`#oauth_token=...`) callback handoff.
* **Apple Sign-In (OIDC):** Code and callback implemented (`oauth.py`); disabled in UI unless Apple Developer credentials (`APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`) and HTTPS callback domain are configured.

---

## 🏗️ Technology Stack

| Layer | Technology | Details |
|---|---|---|
| **Frontend** | Next.js 16, React 19, TypeScript, Tailwind CSS, Recharts | Responsive dark UI + mobile drawer, embedded PDF/image viewer, RAG Assistant, Compare, Workflows |
| **Backend** | Python 3.12, FastAPI, Pydantic v2, PyJWT, Bcrypt | Modular REST API (`/api/*`), JWT auth, Watchdog monitoring |
| **Database** | PostgreSQL 16, pgvector 0.8.7, SQLAlchemy 2.x, Alembic | 16 tables including `vector(768)` embeddings, relationships, workflows, chats, notifications, audit events |
| **Local AI** | Ollama (`qwen3:8b`, `nomic-embed-text`) | Multi-tier centralized config (`fast`/`balanced`/`max`/`embed`), `/nothink` handling, cooldown protection |
| **OCR Engine** | Tesseract OCR 5.5.4 (`pytesseract`, Pillow) | Automated fallback for scanned PDFs and images |

---

## 🚀 Quick Start

### 1. Prerequisites
* **Node.js** >= 20
* **Python** 3.12
* **PostgreSQL** 16 with `pgvector` extension enabled (`CREATE EXTENSION IF NOT EXISTS vector;`)
* **Tesseract OCR** (`brew install tesseract`)
* **Ollama** with local models pulled:
  ```bash
  ollama pull qwen3:8b
  ollama pull nomic-embed-text
  ```

### 2. Configure Environment
Copy `backend/.env.example` to `backend/.env` and set your PostgreSQL URL, JWT secret, and optional Google OAuth credentials.

### 3. Start Backend
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
API docs: `http://localhost:8000/docs`

### 4. Start Frontend
```bash
cd frontend
npm install
npm run dev
```
Web app: `http://localhost:3000`

**Default Demo Account:** `parth@parasite.local` / `password123` (or click `[ Fill Demo Account ]` on `/login`).

---

## 🧪 Testing & Verification

```bash
cd backend
.venv/bin/pytest -v
```

Automated suite covers **79 tests** across 9 test modules:
* `tests/test_auth_api.py` (8 tests): Registration, JWT, login, profile/password, auth guards
* `tests/test_documents.py` (21 tests): Document CRUD, pagination, filtering, search, persistence
* `tests/test_phase2_intake.py` (16 tests): Security validation, SHA-256 deduplication, organization, watcher
* `tests/test_phase3_intelligence.py` (15 tests): Extraction, Tesseract OCR, AI fallback, schema validation, pipeline
* `tests/test_phase4_5_features.py` (4 tests): Health v2, OAuth CSRF/guards, settings wiring, pgvector search, RAG chat, comparisons, workflows, notifications, relationships, insights, audit logs, and User A vs User B isolation
* `tests/test_postgres_live.py` (2 tests): Live PostgreSQL persistence
* `tests/test_ui_update_apis.py` (8 tests): Analytics, watched folders, settings, preview/approve/retry
* `tests/test_path_normalization.py` (2 tests): Folder path normalization
* `tests/test_user_workspace_isolation.py` (3 tests): Workspace isolation and folder scan ownership
