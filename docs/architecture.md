# PARASITE — System Architecture & Design Document
**Task ID: P1-04**

---

## 1. System Overview

**PARASITE** (*Process Automation & Recognition System for Intelligent Task Execution*) is an intelligent document automation platform designed to ingest, track, categorize, and organize high volumes of business and personal documents.

The Phase 1 architecture establishes a solid, decoupled full-stack foundation:

```
┌────────────────────────────────────────────────────────┐
│               Client Tier: Web Browser                 │
│      Dark-themed developer UI, responsive layout       │
└───────────────────────────┬────────────────────────────┘
                            │ HTTP / JSON (Fetch API)
                            ▼
┌────────────────────────────────────────────────────────┐
│            Frontend Tier: Next.js (Port 3000)          │
│  - React 19 App Router                                 │
│  - TypeScript (Strict Mode)                            │
│  - Tailwind CSS                                        │
│  - Client-side data fetching & state management        │
└───────────────────────────┬────────────────────────────┘
                            │ RESTful JSON API
                            ▼
┌────────────────────────────────────────────────────────┐
│            Backend Tier: FastAPI (Port 8000)           │
│  - Python 3.12                                         │
│  - Pydantic v2 Request & Response validation           │
│  - Layered Service Architecture (Routes → Service)     │
│  - SQLAlchemy 2.0 ORM                                  │
│  - Connection pooling & session lifecycle management   │
└───────────────────────────┬────────────────────────────┘
                            │ psycopg3 binary driver
                            ▼
┌────────────────────────────────────────────────────────┐
│             Database Tier: PostgreSQL 16               │
│  - Relational persistence                              │
│  - Native UUID & ENUM types                            │
│  - Indexed created_at & status                         │
│  - Alembic database migration management               │
└────────────────────────────────────────────────────────┘
```

---

## 2. Architectural Principles & Viva Talking Points

When presenting this project at an examination or viva:

1. **Separation of Concerns:**
   - The **Frontend** is solely responsible for user experience, accessibility, responsive UI, and state presentation.
   - The **Backend** is the single source of truth for business logic, validation, and database operations. The browser *never* talks to PostgreSQL directly.
   - The **Database** enforces relational integrity, unique constraints, and typed enumerations.

2. **Deterministic (80%) vs AI (20%):**
   - The application is deliberately architected so deterministic rules handle 80% of workflows (file metadata, checksums, status updates, DB queries).
   - AI/LLM models will be reserved for the 20% where semantic language understanding adds true value (Phase 3).

3. **Stateless Backend & Session Lifecycle:**
   - FastAPI endpoints are stateless. Database connections are yielded through FastAPI's dependency injection (`get_db`) with guaranteed cleanup via Python generators and `finally` blocks, preventing connection leaks.

4. **Type Safety Across the Stack:**
   - Python Pydantic v2 schemas (`DocumentCreate`, `DocumentResponse`) strictly define API contracts.
   - TypeScript interfaces (`Document`, `CreateDocumentPayload`) in Next.js mirror the backend schemas, eliminating runtime shape surprises.

---

## 3. Database Schema Design

The Phase 1 database consists of the `documents` table managed through Alembic migrations (`001_initial.py`).

### Entity-Relationship Diagram

```
+-------------------------------------------------------------+
|                         documents                           |
+----------------------------------+--------------------------+
| id                               | UUID (PK, DEFAULT gen)   |
| original_filename                | VARCHAR(512), NOT NULL   |
| document_type                    | VARCHAR(128), NULLABLE   |
| file_size_bytes                  | BIGINT, NULLABLE         |
| status                           | document_status, NOT NULL|
| error_detail                     | TEXT, NULLABLE           |
| created_at                       | TIMESTAMPTZ, DEFAULT NOW |
| updated_at                       | TIMESTAMPTZ, DEFAULT NOW |
+----------------------------------+--------------------------+
| Indexes:                                                    |
|  - ix_documents_status (B-Tree on status)                   |
|  - ix_documents_created_at (B-Tree on created_at DESC)      |
+-------------------------------------------------------------+
```

### Enumeration: `document_status`
- `pending`: Document record created, waiting for processing.
- `processing`: Document currently being processed (Phase 2+).
- `processed`: Ingestion/OCR/classification successfully completed (Phase 2+).
- `failed`: Processing encountered an error; explanation saved in `error_detail`.

---

## 4. API Endpoints & Contract Boundary

All backend endpoints are prefixed and documented via FastAPI's Swagger UI (`http://localhost:8000/docs`).

| Method | Path | Request Body | Response Code | Description |
|---|---|---|---|---|
| `GET` | `/health` | None | `200 OK` | Backend health check & timestamp probe |
| `GET` | `/api/documents` | None (Query: `status`, `search`, `skip`, `limit`) | `200 OK` | Filtered and paginated document list |
| `GET` | `/api/documents/{id}` | None | `200 OK` / `404 Not Found` | Retrieve single document metadata |
| `POST` | `/api/documents` | `DocumentCreate` JSON | `201 Created` / `422 Unprocessable` | Create new document record |
| `PATCH` | `/api/documents/{id}` | `DocumentUpdate` JSON | `200 OK` / `404 Not Found` | Partial update (status, error, filename) |

---

## 5. Security & Reliability Highlights

1. **Environment-Driven Configuration:**
   - PostgreSQL credentials, host, and port are read from environment variables using `pydantic-settings`.
   - Never hardcode passwords or commit `.env` files into Git.
2. **CORS Restrictions:**
   - FastAPI uses `CORSMiddleware` configured via `ALLOWED_ORIGINS` to allow only authorized frontend origins (`http://localhost:3000`).
3. **Information Disclosure Prevention:**
   - Global exception handlers catch unhandled server errors and return sanitized JSON responses instead of raw SQL queries or stack traces.
4. **Input Sanitization & SQL Injection Immunity:**
   - All database queries use SQLAlchemy parameterized expressions (e.g. `select(Document).where(...)`), completely eliminating SQL injection vectors.
