"""
PARASITE Backend — Storage & Organization Service
==================================================
Deterministic automation for:
- Path sanitation and path traversal prevention
- File validation (MIME, size, executable rejection)
- Content hashing (SHA-256)
- Deterministic file naming
- Deterministic directory organization
"""

import hashlib
import mimetypes
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional, Tuple

from app.core.config import settings

# Supported document categories for folder organization
CATEGORIES = [
    "Invoices",
    "Certificates",
    "Reports",
    "Applications",
    "Identity",
    "Other",
]

# Forbidden executable extensions explicitly denied
FORBIDDEN_EXTENSIONS = {
    ".exe", ".sh", ".bat", ".cmd", ".bin", ".py", ".js", ".vbs",
    ".apk", ".jar", ".app", ".com", ".scr", ".msi", ".dll", ".so",
}

# Standard allowed extensions
ALLOWED_EXTENSIONS = {
    ".pdf", ".png", ".jpg", ".jpeg", ".tiff", ".tif", ".bmp", ".webp",
    ".txt", ".docx", ".doc",
}


def get_storage_root() -> Path:
    """Return the base storage directory as an absolute Path."""
    base = Path(settings.storage_dir)
    if not base.is_absolute():
        # Relative to project backend directory
        base = Path(__file__).resolve().parent.parent.parent / settings.storage_dir
    return base


def init_storage() -> None:
    """Ensure all required deterministic storage directories exist."""
    root = get_storage_root()
    dirs = [
        root / "incoming",
        root / "original",
        root / "duplicates",
        root / "temp",
    ]
    for cat in CATEGORIES:
        dirs.append(root / "organized" / cat)

    for d in dirs:
        d.mkdir(parents=True, exist_ok=True)


def sanitize_filename(filename: str) -> str:
    """Clean filename, strip directory paths, and prevent path traversal."""
    # Strip any directory path components
    basename = os.path.basename(filename).strip()
    
    # Strip leading dots and whitespace
    basename = basename.lstrip(". ")
    
    # Replace any character that is not alphanumeric, dot, dash, or underscore
    cleaned = re.sub(r"[^a-zA-Z0-9._-]", "_", basename)
    
    # Condense consecutive underscores
    cleaned = re.sub(r"_+", "_", cleaned)
    
    if not cleaned or cleaned == "_":
        cleaned = f"document_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}"

    return cleaned[:255]


def calculate_sha256(data: bytes) -> str:
    """Compute the SHA-256 cryptographic hexadecimal digest of raw bytes."""
    return hashlib.sha256(data).hexdigest()


def calculate_file_sha256(file_path: Path) -> str:
    """Compute SHA-256 reading file in chunks to handle larger files safely."""
    hasher = hashlib.sha256()
    with open(file_path, "rb") as f:
        while chunk := f.read(65536):
            hasher.update(chunk)
    return hasher.hexdigest()


def validate_file(
    filename: str,
    file_size: int,
    file_bytes: bytes,
) -> Tuple[bool, str, str]:
    """Validate uploaded document against security and content rules.

    Returns:
        (is_valid: bool, detected_mime: str, error_message: str)
    """
    # 1. Filename checks
    if not filename or not filename.strip():
        return False, "", "Filename cannot be empty."

    if "\0" in filename or ".." in filename or "/" in filename or "\\" in filename:
        return False, "", "Dangerous characters detected in filename (path traversal rejected)."

    ext = Path(filename).suffix.lower()
    if not ext:
        return False, "", "File must have a valid extension."

    if ext in FORBIDDEN_EXTENSIONS:
        return False, "", f"Executable file extension '{ext}' is forbidden for security."

    if ext not in ALLOWED_EXTENSIONS:
        return False, "", f"File extension '{ext}' is not supported. Allowed: {sorted(ALLOWED_EXTENSIONS)}"

    # 2. File size checks
    if file_size <= 0 or len(file_bytes) == 0:
        return False, "", "Uploaded file is empty (0 bytes)."

    if file_size > settings.max_upload_size_bytes:
        max_mb = settings.max_upload_size_bytes // (1024 * 1024)
        return False, "", f"File size exceeds maximum allowed size of {max_mb} MB."

    # 3. Magic byte signature verification
    detected_mime, _ = mimetypes.guess_type(filename)
    detected_mime = detected_mime or "application/octet-stream"

    # Deep verification for common types
    if ext == ".pdf":
        if not file_bytes.startswith(b"%PDF-"):
            return False, "", "Invalid PDF file: Missing %PDF- magic header."
        detected_mime = "application/pdf"
    elif ext in {".png"}:
        if not file_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
            return False, "", "Invalid PNG file: Corrupt header."
        detected_mime = "image/png"
    elif ext in {".jpg", ".jpeg"}:
        if not file_bytes.startswith(b"\xff\xd8\xff"):
            return False, "", "Invalid JPEG file: Corrupt header."
        detected_mime = "image/jpeg"
    elif ext == ".docx":
        if not file_bytes.startswith(b"PK\x03\x04"):
            return False, "", "Invalid DOCX file: Corrupt zip container."
        detected_mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    elif ext == ".txt":
        try:
            file_bytes[:2048].decode("utf-8")
        except UnicodeDecodeError:
            return False, "", "Invalid text file: File contains non-text binary bytes."
        detected_mime = "text/plain"

    return True, detected_mime, ""


def generate_deterministic_filename(
    original_filename: str,
    category: str,
    sha256_hash: str,
    identifier: Optional[str] = None,
) -> str:
    """Generate a clean, collision-resistant deterministic filename.

    Format: {Category}_{YYYYMMDD}_{identifier_or_hash}_{clean_stem}.ext
    """
    ext = Path(original_filename).suffix.lower()
    clean_orig = sanitize_filename(original_filename)
    date_str = datetime.now(timezone.utc).strftime("%Y%m%d")
    cat_prefix = category.capitalize() if category else "Other"

    # If a structured identifier is provided (e.g. invoice/cert number), use it
    if identifier and str(identifier).strip() and str(identifier).upper() != "UNKNOWN":
        clean_id = re.sub(r"[^A-Za-z0-9]", "", str(identifier))[:16]
        if clean_id:
            return f"{cat_prefix}_{date_str}_{clean_id}{ext}"

    stem = Path(clean_orig).stem
    # Remove redundant category prefix from stem if present
    if stem.lower().startswith(cat_prefix.lower()):
        stem = stem[len(cat_prefix):].lstrip("_- ")

    if stem and len(stem) <= 24:
        return f"{cat_prefix}_{date_str}_{sha256_hash[:8]}_{stem}{ext}"
    return f"{cat_prefix}_{date_str}_{sha256_hash[:8]}{ext}"


def save_original_file(
    file_bytes: bytes,
    original_filename: str,
    sha256_hash: str,
) -> Tuple[str, str]:
    """Store the immutable original copy in storage/original/.

    Returns:
        (stored_filename, relative_path_string)
    """
    init_storage()
    root = get_storage_root()
    clean_orig = sanitize_filename(original_filename)
    stored_name = f"{sha256_hash[:12]}_{clean_orig}"
    dest_path = root / "original" / stored_name

    with open(dest_path, "wb") as f:
        f.write(file_bytes)

    # Relative to root for portable DB storage
    rel_path = str(dest_path.relative_to(root.parent))
    return stored_name, rel_path


def organize_file(
    source_path: Path,
    category: str,
    deterministic_name: str,
    is_duplicate: bool = False,
) -> str:
    """Move or copy the file into its deterministic organized directory.

    Returns:
        The relative path string of the organized file.
    """
    init_storage()
    root = get_storage_root()

    if is_duplicate:
        dest_dir = root / "duplicates"
    else:
        cat_name = category if category in CATEGORIES else "Other"
        dest_dir = root / "organized" / cat_name

    dest_dir.mkdir(parents=True, exist_ok=True)
    dest_path = dest_dir / deterministic_name

    # Copy data safely
    with open(source_path, "rb") as src, open(dest_path, "wb") as dst:
        while chunk := src.read(65536):
            dst.write(chunk)

    return str(dest_path.relative_to(root.parent))
