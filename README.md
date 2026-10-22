# PARASITE

**Process Automation & Recognition System for Intelligent Task Execution**

An intelligent document automation platform that provides a centralized, searchable document repository with a web dashboard, FastAPI backend, and PostgreSQL persistence.

---

## Architecture

```
Browser (Next.js Dashboard)
        │  HTTP/JSON
        ▼
FastAPI Backend  (:8000)
        │  SQLAlchemy
        ▼
PostgreSQL Database
```

| Layer | Technology |
|---|---|
| Frontend | Next.js 15, React 19, TypeScript, Tailwind CSS, shadcn/ui |
| Backend | Python 3.14, FastAPI, Pydantic v2 |
| ORM | SQLAlchemy 2.x |
| Database | PostgreSQL 16 |
| Migrations | Alembic |

---

## Prerequisites

| Tool | Version |
|---|---|
| Node.js | ≥ 20 |
| npm | ≥ 10 |
| Python | ≥ 3.11 |
| PostgreSQL | 16 (local) |

---

## Quick Start

### 1 — Clone and enter the project

```bash
git clone https://github.com/goyalparth699-blip/PARASITE-project.git
cd PARASITE-project
```

### 2 — Configure environment variables

```bash
cp .env.example .env
# Edit .env and fill in your PostgreSQL credentials
```

### 3 — Set up PostgreSQL (macOS with Homebrew)

```bash
brew install postgresql@16
brew services start postgresql@16
# Create database and user
psql postgres -c "CREATE USER parasite_user WITH PASSWORD 'your_secure_password';"
psql postgres -c "CREATE DATABASE parasite_db OWNER parasite_user;"
```

### 4 — Set up the backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
# Run database migrations
alembic upgrade head
# Start the backend server
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

API docs are available at: http://localhost:8000/docs

### 5 — Set up the frontend (in a new terminal)

```bash
cd frontend
npm install
# Copy the frontend env file
cp .env.local.example .env.local
# Start the development server
npm run dev
```

Dashboard is available at: http://localhost:3000

---

## Running Tests

### Backend tests

```bash
cd backend
source .venv/bin/activate
pytest tests/ -v
```

### Frontend type-check

```bash
cd frontend
npm run type-check
```

---

## Project Structure

```
PARASITE/
├── frontend/               # Next.js application
│   ├── src/
│   │   ├── app/            # App router pages
│   │   ├── components/     # Reusable UI components
│   │   ├── lib/            # API client and utilities
│   │   └── types/          # TypeScript type definitions
│   └── ...
├── backend/                # FastAPI application
│   ├── app/
│   │   ├── api/routes/     # API endpoint handlers
│   │   ├── core/           # Settings and configuration
│   │   ├── db/             # Database session management
│   │   ├── models/         # SQLAlchemy ORM models
│   │   ├── schemas/        # Pydantic request/response schemas
│   │   └── services/       # Business logic layer
│   ├── tests/              # Pytest test suite
│   └── alembic/            # Database migrations
├── docs/                   # Architecture and requirements docs
├── .env.example            # Environment variable template
└── README.md
```

---

## API Reference

| Method | Route | Description |
|---|---|---|
| GET | `/health` | Backend health check |
| GET | `/api/documents` | List all document records |
| GET | `/api/documents/{id}` | Get a single document by ID |
| POST | `/api/documents` | Create a new document record |
| PATCH | `/api/documents/{id}` | Update document metadata or status |

Full interactive documentation: http://localhost:8000/docs

---

## Development Phase

**Current: Phase 1 — Product Foundation & Dashboard**

Phase 1 delivers: dashboard UI, document library, FastAPI backend, PostgreSQL persistence, and end-to-end document record workflow.

**Upcoming phases** (not yet implemented):
- Phase 2: File ingestion and OCR
- Phase 3: AI-based classification and extraction
- Phase 4: Automation workflows and scheduling
- Phase 5: Advanced analytics, reporting, and production hardening

---

## License

See [LICENSE](./LICENSE).
