# PARASITE

**Process Automation & Recognition System for Intelligent Task Execution**

An enterprise-grade, intelligent document automation and processing platform featuring a Next.js web dashboard, FastAPI backend, PostgreSQL 16 persistence, deterministic file ingestion and deduplication (Phase II), and local AI-driven extraction and OCR (Phase III).

---

## Architectural Philosophy

PARASITE follows a strict design ratio:
- **80% Deterministic Automation**: File validation, SHA-256 deduplication, deterministic timestamped renaming, folder organization, audit logging, and background filesystem event monitoring.
- **20% Artificial Intelligence**: Local LLM document understanding, classification into structured schemas, and OCR text extraction from scanned documents.

```
Incoming Documents (Web Upload / Incoming Watcher)
         │
         ▼
[ Stage 1: Validation ] ──► Reject executables, path traversal, >25MB
         │
         ▼
[ Stage 2: Hashing ] ────► SHA-256 Checksum computed
         │
         ▼
[ Stage 3: Deduplication ] ──(Duplicate)──► Stored in storage/duplicates/
         │ (Unique)
         ▼
[ Stage 4: Text Extraction & OCR ] ──► pypdf / docx / Tesseract OCR
         │
         ▼
[ Stage 5: Normalization ] ──────────► Unicode NFKC, control-char strip
         │
         ▼
[ Stage 6: Local AI Intelligence ] ──► Ollama (Qwen 3.5 / Sulphur-2-base)
         │
         ▼
[ Stage 7: Schema Validation & Scoring ] ──► Confidence score & schema checks
         │
         ▼
[ Stage 8: Organization & Audit ] ──► Stored in storage/organized/<Category>/
                                  ──► Written to PostgreSQL + Processing Logs
```

---

## Technology Stack

| Layer | Technology | Details |
|---|---|---|
| **Frontend** | Next.js 16, React 19, TypeScript, Tailwind CSS | Turbopack, Lucide Icons, Status Badges |
| **Backend** | Python 3.12, FastAPI, Pydantic v2 | Async endpoints, multipart upload, file streaming |
| **Database** | PostgreSQL 16 + SQLAlchemy 2.x + Alembic | Indexed UUIDs, SHA-256 indexes, JSON metadata |
| **OCR Engine** | Tesseract OCR 5.5.4 (`pytesseract`, Pillow) | Automated fallback for scanned documents/images |
| **Local AI Engine** | Ollama (`hf.co/SulphurAI/Sulphur-2-base:latest`) | Qwen 3.5 9.2B, JSON-constrained prompting |
| **Filesystem Watcher** | Watchdog | Real-time monitoring of `storage/incoming` |

---

## Directory Organization

```
storage/
├── original/       # Exact byte-for-byte copies of ingested files
├── incoming/       # Monitored drop-folder for automatic Watchdog ingestion
├── duplicates/     # Files flagged as SHA-256 duplicates
└── organized/      # Deterministically categorized and renamed files
    ├── Invoices/
    ├── Certificates/
    ├── Reports/
    ├── Applications/
    ├── Identity/
    └── Other/
```

---

## Prerequisites

| Tool | Version | Purpose |
|---|---|---|
| **Node.js** | ≥ 20 | Next.js frontend |
| **Python** | 3.12 | FastAPI backend services |
| **PostgreSQL** | 16 | Relational persistence & audit trail |
| **Tesseract OCR** | ≥ 5.0 | Optical character recognition |
| **Ollama** | Latest | Local LLM server running Qwen 3.5 |

---

## Quick Start

### 1 — Clone and enter repository
```bash
git clone https://github.com/goyalparth699-blip/PARASITE-project.git
cd PARASITE-project
```

### 2 — Configure environment
```bash
cp .env.example .env
# Verify POSTGRES credentials and OLLAMA_BASE_URL (http://localhost:11434)
```

### 3 — Start PostgreSQL & Ollama
```bash
# PostgreSQL
brew services start postgresql@16

# Ollama (in a separate terminal)
ollama run hf.co/SulphurAI/Sulphur-2-base:latest
```

### 4 — Start Backend
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
API Documentation: [http://localhost:8000/docs](http://localhost:8000/docs)

### 5 — Start Frontend
```bash
cd frontend
npm install
npm run dev
```
Web Dashboard: [http://localhost:3000](http://localhost:3000)

---

## API Reference

### Document Management & Processing
| Method | Route | Description |
|---|---|---|
| `POST` | `/api/documents/upload` | Upload document file and execute full pipeline |
| `GET` | `/api/documents` | List records with status/search filters and pagination |
| `GET` | `/api/documents/{id}` | Retrieve single record with metadata and logs |
| `PATCH` | `/api/documents/{id}` | Update document record fields |
| `GET` | `/api/documents/{id}/logs` | Retrieve chronological audit trail for document |
| `GET` | `/api/documents/{id}/download` | Stream and download original stored document |
| `GET` | `/api/logs` | Global audit trail of recent processing logs |

### Background Automations
| Method | Route | Description |
|---|---|---|
| `GET` | `/api/watcher/status` | Get incoming folder watcher state |
| `POST` | `/api/watcher/start` | Start incoming folder watcher |
| `POST` | `/api/watcher/stop` | Stop incoming folder watcher |

---

## Testing & Verification

The test suite includes 54 automated unit and integration tests covering all three phases:

```bash
cd backend
source .venv/bin/activate
pytest tests/ -v
```

### Test Breakdown
- `tests/test_documents.py`: 21 tests (Phase I CRUD, pagination, filtering, persistence)
- `tests/test_phase2_intake.py`: 16 tests (Phase II file validation, SHA-256 deduplication, organization, watcher)
- `tests/test_phase3_intelligence.py`: 15 tests (Phase III text extraction, Tesseract OCR, Ollama AI classification, schema validation)
- `tests/test_postgres_live.py`: 2 tests (Live PostgreSQL 16 persistence, table constraints, and duplicate checks)

---

## Project Status

- [x] **Phase 1 — Foundation & Web Dashboard**: Complete
- [x] **Phase 2 — Core Document Intake & Deterministic Automation**: Complete
- [x] **Phase 3 — Intelligent Processing & Local AI (OCR & LLM)**: Complete
- [ ] **Phase 4 — Advanced Workflow Engine & Custom Automation Rules**: Planned
- [ ] **Phase 5 — Production Hardening & Analytics**: Planned
