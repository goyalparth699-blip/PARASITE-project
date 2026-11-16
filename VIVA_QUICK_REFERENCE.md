# PARASITE — Viva Quick Reference & Demonstration Guide

> **Project Title:** PARASITE — Process Automation and Recognition System for Intelligent Task Execution  
> **Student / Lead Developer:** Parth Goyal  
> **Tech Stack:** Python 3.12 · FastAPI · PostgreSQL 16 · Next.js 16 (React 19) · Ollama (Local AI) · Tesseract OCR · Watchdog  
> **Scope:** Complete Phase 1 (Foundation), Phase 2 (Intake & Rules), and Phase 3 (Intelligence & Auth)  

---

## 1. One-Sentence Project Definition

> *"PARASITE is an offline-first, intelligent document processing system that combines 80% deterministic rules with 20% local AI to automatically ingest, deduplicate, OCR, classify, extract structured data from, and file unstructured documents without external cloud dependencies."*

---

## 2. Architecture & The "80% Deterministic / 20% AI" Philosophy

| Component | Responsibility | Why Deterministic or AI? |
|---|---|---|
| **Intake & Security** | File size check, MIME detection, path sanitization | **100% Deterministic:** Guarantees security and rejects malicious paths before execution. |
| **Deduplication** | SHA-256 cryptographic hash computation | **100% Deterministic:** Byte-for-byte exact matching. Zero false positives. |
| **Text Extraction** | PyPDF / python-docx / txt extraction | **Deterministic:** Fast direct text reading without LLM latency. |
| **OCR Fallback** | Tesseract OCR 5.5.4 | **Rule-based heuristic:** Triggered only if extracted text < 20 characters. |
| **Classification** | Ollama (`hf.co/SulphurAI/Sulphur-2-base`) | **20% Local AI:** Semantic reasoning across unstructured language (Invoices, Certificates, Reports, etc.). |
| **Field Extraction** | Prompt with strict JSON schema | **AI + Schema Scoring:** AI suggests fields; Pydantic validates and scores confidence. |
| **Naming & Storage** | Timestamp + Sanitized Category + ID | **100% Deterministic:** Predictable file paths (`storage/organized/<Category>/...`). |
| **Audit Trail** | PostgreSQL `processing_logs` table | **100% Deterministic:** Complete chronological timestamped lifecycle history. |

### Why not 100% AI?
1. **Speed & Efficiency:** SHA-256 hashing takes 2 milliseconds. Calling an LLM takes 1–3 seconds. Using AI to check for duplicate files is wasteful.
2. **Predictability:** File system operations (moving, renaming, deleting) must be strictly reproducible and never hallucinate file paths.
3. **Cost & Privacy:** 100% local execution means zero API subscription fees and zero confidential document leaks.

---

## 3. End-to-End Live Demonstration Script (3 to 5 Minutes)

### Step 1: Login & Authentication
1. Open `http://localhost:3000`.
2. The route guard automatically redirects unauthenticated requests to `/login`.
3. Click the **`[ ⚡ Fill Demo Account (Parth) ]`** quick-fill button.
4. Click **Sign In**. Show that the JWT Bearer token is validated by FastAPI against PostgreSQL.

### Step 2: Dashboard Overview
1. Show the personalized greeting: *"Welcome back, Parth Goyal"*.
2. Highlight real-time database stats: Total Documents, Processed, Review Needed, Duplicates.
3. Switch time filters (**Today**, **Last 7 Days**, **All Time**) — show that Recharts graphs update dynamically from live database queries.

### Step 3: Upload & Intelligent Processing
1. Click **`[ Upload Document ]`**.
2. Select an invoice or certificate file (e.g. `tests/fixtures/sample_invoice.pdf` or any text/PDF file).
3. Once uploaded, click into the document record:
   - **Embedded In-App Viewer:** Notice the document displays immediately on the left without needing an external download.
   - **AI Extraction Panel:** Show the detected Category (**Invoices**), Confidence Score (e.g., `0.95`), and extracted fields (Invoice #, Total Due, Date).
   - **Audit Timeline:** Show the step-by-step logs (`intake` → `validation` → `hashing` → `text_extraction` → `ai_analysis` → `organization`).

### Step 4: Duplicate Interception
1. Click **`[ Upload Document ]`** and upload the **exact same file** again.
2. Show that PARASITE immediately detects the SHA-256 collision:
   - Status marked as **Duplicate**.
   - Linked to the original document ID.
   - File quarantined into `storage/duplicates/` without wasting GPU/CPU cycles on OCR or AI.

### Step 5: Folder Watching (Processing Page)
1. Navigate to the **Processing** page (`/processing`).
2. Show the active watched folder (`storage/incoming`).
3. Explain: *"When a user drops files into this folder on their hard drive, Python Watchdog triggers the background intake pipeline automatically."*

### Step 6: Account & Settings
1. Navigate to **Settings** (`/settings`).
2. Show the **Account & Security** tab:
   - Display name editing.
   - Password change with current password verification.
   - Active JWT session verification.
3. Show **System Diagnostics**: All 4 indicators green (FastAPI API, PostgreSQL Database, Ollama AI, Tesseract OCR).

---

## 4. Top 10 Viva Questions & Expert Answers

### Q1: What is the core problem PARASITE solves?
> **Answer:**  
> Most organizations receive hundreds of unorganized documents across downloads, emails, and folders. Manual renaming, reading, categorizing, and checking for duplicates is slow and error-prone. Cloud AI solutions like AWS Textract or OpenAI require expensive APIs and expose sensitive data to third parties. PARASITE automates the entire ingestion-to-filing pipeline completely locally on the device with zero cloud dependencies.

### Q2: Why did you choose PostgreSQL over MongoDB or SQLite?
> **Answer:**  
> Document automation requires strict relational integrity (foreign keys between documents, audit logs, and users) and ACID compliance. PostgreSQL provides:
> 1. Native UUID primary keys for distributed-safe IDs.
> 2. Unique indexes on SHA-256 hashes to guarantee duplicate prevention.
> 3. Flexible `JSONB` columns for storing variable extracted metadata schemas without sacrificing relational constraints.
> 4. Production-grade concurrency handling for background folder watchers.

### Q3: How does duplicate detection work? Why not just check the filename?
> **Answer:**  
> Filenames are unreliable because two completely different files can be named `document.pdf` or `scan001.pdf`, while the exact same invoice might be downloaded as `invoice.pdf` and `invoice (1).pdf`. PARASITE reads the file bytes and calculates an industry-standard **SHA-256 cryptographic hash**. If the hash already exists in PostgreSQL, PARASITE instantly flags it as a duplicate regardless of filename.

### Q4: What happens if a scanned document or photograph is uploaded?
> **Answer:**  
> PARASITE uses an **adaptive text extraction strategy**:
> 1. It first attempts native digital extraction (using `pypdf` for PDFs or `python-docx` for Word docs), which is instantaneous.
> 2. If the character count is below 20 (indicating an image or scanned document), it automatically triggers **Tesseract OCR 5.5.4** with Pillow preprocessing to extract the characters.
> 3. Both the method and fallback flag are recorded in the document audit trail.

### Q5: How do you interact with the Local LLM, and why Ollama?
> **Answer:**  
> Ollama manages and serves quantized open-weights models (such as `Qwen 3.5 9.2B / Sulphur-2-base`) via a local HTTP endpoint (`http://localhost:11434`). We query it with structured prompts requesting JSON output conforming to our schema. This provides state-of-the-art semantic comprehension completely offline with zero latency or subscription costs.

### Q6: How do you prevent AI hallucinations from corrupting the database?
> **Answer:**  
> We enforce a **Schema Validation & Confidence Scoring layer**:
> 1. Raw LLM responses are parsed and validated through **Pydantic v2 schemas**.
> 2. Extracted dates, invoice numbers, and monetary amounts are validated with regex and numeric ranges.
> 3. A composite confidence score (0.0 to 1.0) is calculated based on field presence and validity.
> 4. If confidence is below the user-configured threshold (default 0.70), the document is marked as **Review Required** rather than Processed, requiring human approval.

### Q7: How does Authentication work?
> **Answer:**  
> We use industry-standard security:
> 1. Passwords are never stored in plaintext; they are hashed using **Bcrypt** with random salts and 12 work rounds.
> 2. Upon successful credential verification, the backend issues an **HS256 JWT access token** containing the user's UUID and expiration timestamp.
> 3. The frontend stores this in client storage and injects it into the `Authorization: Bearer <token>` header for all API requests.
> 4. A client-side `AuthGuard` protects all internal routes (`/`, `/documents`, `/processing`, `/logs`, `/settings`) and redirects unauthenticated users to `/login`.

### Q8: How does folder monitoring work without freezing the application?
> **Answer:**  
> We use the Python **`watchdog`** library, which leverages OS-level filesystem notification APIs (such as `kqueue` on macOS or `inotify` on Linux). When a file is created or dropped in a watched folder, Watchdog receives an asynchronous event, checks file lock status to ensure writing is complete, and runs the intake pipeline in a background thread.

### Q9: What is the purpose of the "Review Required" status?
> **Answer:**  
> Real-world automation must have a "human-in-the-loop" safety mechanism. If an invoice is torn, blurred, or missing an invoice number, marking it as successfully processed could corrupt business records. Marking it as **Review Required** flags it on the Dashboard and Documents page, allowing a human reviewer to inspect the embedded document viewer and click **[Approve Document]** or **[Retry Processing]**.

### Q10: How are database changes managed between development phases?
> **Answer:**  
> We use **Alembic** migrations:
> - Revision `001`: Initial `documents` and `processing_logs` tables.
> - Revision `002`: Phase 2 & 3 intelligence columns (`confidence_score`, `extracted_text`, `extracted_metadata`).
> - Revision `003`: `watched_folders` and `user_settings` tables.
> - Revision `004`: `users` authentication table and `documents.user_id` foreign key.
> This allows version-controlled, reproducible database schema management across environments.

---

## 5. Storage Directory Structure

```
storage/
├── incoming/       # Monitored drop-folder for automatic Watchdog intake
├── original/       # Byte-for-byte exact copies of all ingested files
├── duplicates/     # Quarantined duplicate files identified by SHA-256
└── organized/      # Deterministically organized category folders
    ├── Invoices/
    ├── Certificates/
    ├── Reports/
    ├── Applications/
    ├── Identity/
    └── Other/
```

---

## 6. Test Suite Summary
- **70 total automated tests** passing in `backend/tests/`.
- Run command: `cd backend && pytest tests/ -v`
- Coverage includes: Document CRUD, Intake validation, SHA-256 deduplication, Tesseract OCR, Ollama AI classification, Pydantic schema validation, Live PostgreSQL constraints, Watched folder management, JWT authentication, and Document ownership.
