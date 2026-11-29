# PARASITE — Functional Requirements & Phase Execution Scope
**Covers Phase I, Phase II, Phase III, Phase IV, and Phase V Delivery**

---

## 1. Project Purpose

PARASITE (Process Automation & Recognition System for Intelligent Task Execution) is a local-first intelligent document automation platform designed to ingest, validate, deduplicate, extract, classify, index, compare, connect, automate, and analyze business and personal documents without external cloud dependencies.

---

## 2. Phase Delivery Matrix

| Phase | Title | Scope | Status | Verification |
|---|---|---|---|---|
| **Phase I** | Foundation & Web Dashboard | Next.js dark UI, FastAPI, PostgreSQL persistence, CRUD endpoints, Auth & user isolation | **COMPLETED** | Verified with 21 CRUD tests, 8 auth tests, live PostgreSQL tests |
| **Phase II** | Core Intake & Deterministic Automation | Drag-and-drop upload, 25 MB validation, magic bytes, user-scoped SHA-256 deduplication, deterministic naming & directory organization, multi-folder Watchdog monitoring, processing logs | **COMPLETED** | Verified with 16 intake tests & workspace isolation tests |
| **Phase III** | Intelligent Processing & Local AI | Multi-format extraction (PDF, DOCX, TXT), Tesseract OCR fallback, text normalization, Ollama `qwen3:8b` classification & JSON extraction, schema validation & composite confidence scoring | **COMPLETED** | Verified with 15 intelligence tests & settings wiring tests |
| **Phase IV** | Semantic Search, RAG Assistant & Comparison | `pgvector` embeddings (`nomic-embed-text`), semantic search (`/api/search`), multi-turn RAG document chat (`/api/chat/*`) with citations, document comparison (`/api/comparisons`) | **COMPLETED** | Verified with Phase IV/V integration & live Ollama verification |
| **Phase V** | Workflows, Relationships, Notifications & Insights | Automation workflow engine (`/api/workflows`), auto-discovered document relationships (`/api/documents/{id}/relationships`), notifications (`/api/notifications`), AI insights (`/api/insights`), security audit events (`/api/audit`) | **COMPLETED** | Verified with Phase IV/V integration, isolation tests & live UI checks |

---

## 3. Security & Isolation Guarantees

- [x] **No auto-seeded default folders or sample documents** on user registration or startup.
- [x] **Strict user scoping** across documents (`user_id == current_user.id`, null-user documents hidden), watched folders, search chunks, chat conversations, comparisons, workflows, notifications, insights, settings, and audit logs.
- [x] **OAuth CSRF state validation** on Google & Apple flows and URL-fragment token handoff (`#oauth_token=...`).
- [x] **Password & Demo Endpoint Guards**: `/api/auth/seed-demo` requires authentication; `/api/auth/change-password` rejects OAuth-only accounts cleanly.
- [x] **External Credential Honesty**: Google OAuth works locally via configured credentials in `backend/.env`; Apple Sign-In remains explicitly disabled in the UI until Apple Developer credentials and HTTPS callback domain are supplied.
