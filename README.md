# PARASITE

**Process Automation & Recognition System for Intelligent Task Execution**

An enterprise-grade, intelligent document processing and automation platform. PARASITE takes care of understanding, categorizing, extracting information from, and organizing your documents — 100% offline and locally on your computer with zero external cloud dependencies.

---

## 🌟 What PARASITE Does (In Simple Words)

> *"PARASITE watches the folders you select. When a new document appears, it detects the file, extracts its text, identifies what type of document it is, extracts important information (like invoice numbers, dates, and amounts), renames it cleanly, and organizes it automatically into your library."*

You don't need to learn complicated technical details or manage database records. Give PARASITE your documents, and PARASITE takes care of understanding and organizing them.

---

## 🧭 User Guide & Core Capabilities

### 1. How Documents Enter the System
* **Direct Web Upload:** Click the **Upload Document** button from any screen to upload PDFs, Word documents, images, or text files.
* **Monitored Folders (Automatic Intake):** Set up any folder on your computer (like `storage/incoming` or your `Downloads` folder). Whenever you drop a file in that folder, PARASITE picks it up instantly, processes it, and cleans up the staging area.

### 2. How Documents are Processed
Every document runs through an intelligent 80% deterministic / 20% AI pipeline:
1. **Intake & Security Check:** Validates file size (up to 25 MB), prevents corrupted or dangerous files, and checks format.
2. **Duplicate Check (SHA-256):** If you upload the exact same file twice, PARASITE catches it and places it in your `duplicates/` folder without wasting resources.
3. **Text Extraction & OCR:** Reads digital text from PDFs and DOCX files. If a document is a scanned image or raster PDF, it automatically runs **Tesseract OCR** to read the letters.
4. **Document Classification (Local AI):** Uses a local Ollama LLM (`Qwen 3.5 9.2B`) to understand what the document is:
   * **Invoices & Bills**
   * **Certificates & Degrees**
   * **Reports & Analyses**
   * **Applications & Forms**
   * **Identity Documents**
5. **Key Information Extraction:** Pulls out essential details like invoice numbers, vendor names, dates, amounts, certificate titles, and credential recipients.
6. **Clean Renaming & Organization:** Files the document into clean, organized folders (e.g. `storage/organized/Invoices/Invoice_20261116_INV1024.pdf`).

### 3. Understanding Document Statuses
* **Processed ✓:** The document was read cleanly, categorized with high confidence, and filed.
* **Review Needed ⚠️:** PARASITE extracted the document, but wants a human to double-check because a required field was missing or confidence was borderline. You can click **[Approve Document]** right inside the viewer to confirm it.
* **Failed ✗:** Processing couldn't finish (for example, if the file was empty or corrupted). You can click **[Retry Processing]** to re-run the pipeline anytime.
* **Duplicate ⧉:** An identical copy of this file already exists in your library.

### 4. Viewing Documents Without Downloading Them
Clicking any document opens the **In-App Document Viewer**:
* **PDFs:** Embedded interactive PDF viewer with browser zoom, scroll, and page navigation.
* **Images (PNG, JPG, TIFF):** Interactive image preview with zoom in (+), zoom out (-), reset, and fit controls.
* **Text (.txt):** Monospace text viewer with readable typography.
* **Word Documents (.docx):** Explanatory preview card with a one-click download button.
* **Human Information Panel:** View a concise summary, key fields (Amount, Company, Dates), what the document contains, extracted text, and processing history side-by-side.

### 5. Finding Documents Quickly
The **Documents** page gives you instant search and scannable filters:
* **Search:** Search by filename, category, or any keyword in the document's content.
* **Filters:** Filter by Type, Status, File Format, Date Range, Duplicates, or Needs Review.
* **Filter Chips:** Active filters show up as chips (e.g., `Invoice ×`, `Processed ×`) with a one-click `[Clear all]` button.
* **Views:** Switch effortlessly between **Table View** and **Cards View**.

### 6. Managing Monitored Folders (Processing Workspace)
Visit the **Processing** page to manage monitored folders:
* See your active folders, documents processed today, and current activity.
* Add new monitored folders with one-click presets (`storage/incoming`, `storage/inbox`).
* Click **[Process Existing Files]** to immediately scan and process files already sitting in a folder.
* **[Pause]** or **[Enable]** folders with one switch.

### 7. User Authentication & Account Security
PARASITE features database-backed authentication and session protection:
* **User Accounts:** Users register with email, display name, and password, securely stored in the PostgreSQL `users` table.
* **Bcrypt Password Hashing:** Salted hashes generated via 12-round bcrypt; plaintext passwords are never stored or logged.
* **JWT Bearer Sessions:** Stateless tokens signed with HS256 algorithm; session persists across browser refreshes.
* **Google Sign-In (OAuth 2.0):** Real Google OAuth integration via authorization code flow. Requires `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from Google Cloud Console.
* **Apple Sign-In (OpenID Connect):** Real Apple Sign In via OIDC. Requires Apple Developer credentials (`APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`).
* **Account Linking:** OAuth sign-in with an email matching an existing account links to that account — no duplicate users are created.
* **User Data Isolation:** Every user's documents, watched folders, analytics, activity, and settings are strictly isolated. A new account always starts with zero data.
* **Viva Quick Demo Account:** Instant one-click login for demonstration: `parth@parasite.local` / `password123`.
* **Account Settings:** Live profile editing (display name), password changing with verification, and clean logout.

### 8. Settings & Personalization
Visit **Settings** to customize PARASITE:
* **Account & Security:** Manage user profile, change password, and sign out.
* **General:** Set your display name, default library view (Table vs Cards), and date format.
* **Documents:** Choose default sort order and initial status filters.
* **Processing:** Adjust the **AI Confidence Approval Threshold** slider (0% to 100%), toggle auto-processing, duplicate detection, and OCR.
* **Privacy & Local AI:** View verification of 100% on-device processing.
* **System Diagnostics:** Live health pinging for FastAPI, PostgreSQL, Ollama, and Tesseract.

---

## 🔒 100% Privacy & Local AI Guarantee

PARASITE is engineered around an **offline-first, zero-cloud architecture**:
* **Zero Cloud APIs:** No document data, text, or file hashes are ever sent to external cloud LLMs.
* **Local OCR:** Tesseract 5.5.4 runs natively on your machine.
* **Local LLM:** Ollama runs Qwen 3.5 locally at `http://localhost:11434`.
* **Local Database:** PostgreSQL 16 stores your library and audit trail on `localhost:5432`.

---

## 🏗️ Technology Stack

| Layer | Technology | Details |
|---|---|---|
| **Frontend** | Next.js 16, React 19, TypeScript, Tailwind CSS, Recharts | Interactive charts, embedded PDF/image viewer, Auth Guard, responsive split-screen |
| **Backend** | Python 3.12, FastAPI, Pydantic v2, PyJWT, Bcrypt | High-performance async REST API, JWT auth, inline streaming, multipart upload |
| **Database** | PostgreSQL 16, SQLAlchemy 2.x, Alembic | Indexed UUIDs, users table, document ownership FK, SHA-256 collision index |
| **OCR Engine** | Tesseract OCR 5.5.4 (`pytesseract`, Pillow) | Automated fallback for scanned documents and images |
| **Local AI Engine** | Ollama (`Qwen 3.5 9.2B / Sulphur-2-base`) | Strict JSON extraction and semantic document classification |
| **Filesystem Watcher** | Watchdog | Multi-folder dynamic background event monitoring |

---

## 🚀 Quick Start

### 1. Prerequisites
* **Node.js** ≥ 20
* **Python** 3.12
* **PostgreSQL** 16
* **Tesseract OCR** (`brew install tesseract`)
* **Ollama** (`ollama run hf.co/SulphurAI/Sulphur-2-base:latest`)

### 2. Configure Environment
```bash
cp .env.example .env
```

### 3. Start Backend
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
Interactive API Documentation: [http://localhost:8000/docs](http://localhost:8000/docs)

### 4. Start Frontend
```bash
cd frontend
npm install
npm run dev
```
Web Application: [http://localhost:3000](http://localhost:3000)

**Default Demo Credentials:**
- Email: `parth@parasite.local`
- Password: `password123`
*(Or click `[ Fill Demo Account ]` on `/login` for one-click access)*

---

## 🧪 Testing & Verification

The test suite includes **75 automated tests** covering the full intake, OCR, AI classification, authentication, analytics, user isolation, and user actions:

```bash
cd backend
source .venv/bin/activate
pytest tests/ -v
```

### Test Breakdown
* `tests/test_auth_api.py`: 8 tests (Registration, JWT issuance, login, profile update, password change, document user ownership)
* `tests/test_documents.py`: 21 tests (CRUD, pagination, filtering, search, persistence)
* `tests/test_phase2_intake.py`: 16 tests (File validation, SHA-256 deduplication, organization, download, watcher)
* `tests/test_phase3_intelligence.py`: 15 tests (Text extraction, Tesseract OCR, Ollama classification, schema validation, E2E pipeline)
* `tests/test_postgres_live.py`: 2 tests (Live PostgreSQL persistence and constraint integrity)
* `tests/test_ui_update_apis.py`: 8 tests (Analytics aggregation, watched folders management, user settings, document preview, retry, approval)
* `tests/test_path_normalization.py`: 2 tests (Watched folder path cleaning and normalization)
* `tests/test_user_workspace_isolation.py`: 3 tests (New user empty workspace, cross-user isolation, scan ownership)

---

## 📁 Storage Directory Structure

```
storage/
├── original/       # Byte-for-byte exact copies of all ingested files
├── incoming/       # Monitored drop-folder for automatic Watchdog intake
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

## 🔐 OAuth Setup (Optional)

Google and Apple Sign-In are fully implemented but require external credentials. Email/password authentication works without any configuration.

### Google OAuth 2.0
1. Go to [Google Cloud Console → APIs & Credentials](https://console.cloud.google.com/apis/credentials).
2. Create an OAuth 2.0 Client ID (Web application).
3. Add `http://localhost:8000/api/auth/google/callback` as an authorized redirect URI.
4. Set in `backend/.env`:
   ```
   GOOGLE_CLIENT_ID=your_client_id
   GOOGLE_CLIENT_SECRET=your_client_secret
   GOOGLE_REDIRECT_URI=http://localhost:8000/api/auth/google/callback
   ```

### Apple Sign In
1. Go to [Apple Developer → Identifiers](https://developer.apple.com/account/resources/identifiers).
2. Register a Services ID and configure Sign in with Apple.
3. Create a private key for Sign in with Apple.
4. Set in `backend/.env`:
   ```
   APPLE_CLIENT_ID=your_services_id
   APPLE_TEAM_ID=your_team_id
   APPLE_KEY_ID=your_key_id
   APPLE_PRIVATE_KEY=-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----
   APPLE_REDIRECT_URI=http://localhost:8000/api/auth/apple/callback
   ```

> Without these credentials, the OAuth buttons will return a 501 error with setup instructions. Email/password login remains fully operational.

---

## 📄 License

Educational and research project for Process Automation & Recognition System for Intelligent Task Execution (PARASITE).
