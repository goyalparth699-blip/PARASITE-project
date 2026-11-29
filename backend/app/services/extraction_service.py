"""
PARASITE Backend — Document Text Extraction Engine
===================================================
Extracts raw text from multiple document formats:
- Digital PDFs (via pypdf)
- Word Documents (via python-docx)
- Plain Text files (UTF-8, Latin-1, CP1252)
- Scanned documents and images (via Tesseract OCR integration)
"""

import io
import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

import pypdf
import docx

from app.services import normalization_service, ocr_service

logger = logging.getLogger("parasite.extraction")


@dataclass
class ExtractionResult:
    text: str
    method: str  # "pdf_digital", "pdf_ocr", "ocr_image", "docx", "plain_text", "empty"
    page_count: int = 1
    char_count: int = 0
    had_ocr_fallback: bool = False


def extract_text_from_bytes(
    file_bytes: bytes,
    filename: str,
    mime_type: Optional[str] = None,
    enable_ocr: bool = True,
) -> ExtractionResult:
    """
    Extract text content from raw file bytes with automatic format routing
    and OCR fallback when digital text is absent and enable_ocr is True.
    """
    ext = Path(filename).suffix.lower()
    mime = (mime_type or "").lower()

    # 1. Plain Text files
    if ext in (".txt", ".log", ".csv", ".json") or "text/" in mime:
        try:
            raw_text = file_bytes.decode("utf-8")
        except UnicodeDecodeError:
            try:
                raw_text = file_bytes.decode("latin-1")
            except Exception:
                raw_text = file_bytes.decode("utf-8", errors="replace")

        cleaned = normalization_service.clean_text(raw_text)
        return ExtractionResult(
            text=cleaned,
            method="plain_text",
            page_count=1,
            char_count=len(cleaned),
        )

    # 2. PDF Documents
    if ext == ".pdf" or "pdf" in mime:
        digital_text = ""
        page_count = 1
        try:
            reader = pypdf.PdfReader(io.BytesIO(file_bytes))
            page_count = len(reader.pages)
            extracted_pages: list[str] = []
            for page in reader.pages:
                page_text = page.extract_text() or ""
                if page_text.strip():
                    extracted_pages.append(page_text.strip())
            digital_text = "\n\n".join(extracted_pages).strip()
        except Exception as exc:
            logger.warning("Digital PDF text extraction failed: %s", exc)

        cleaned_digital = normalization_service.clean_text(digital_text)

        # If digital text is rich enough, use it
        if len(cleaned_digital) >= 30:
            return ExtractionResult(
                text=cleaned_digital,
                method="pdf_digital",
                page_count=page_count,
                char_count=len(cleaned_digital),
            )

        # Otherwise, attempt OCR on embedded PDF images if OCR is enabled
        if not enable_ocr:
            return ExtractionResult(
                text=cleaned_digital,
                method="pdf_digital",
                page_count=page_count,
                char_count=len(cleaned_digital),
                had_ocr_fallback=False,
            )

        logger.info("PDF has minimal digital text (%d chars); triggering OCR fallback", len(cleaned_digital))
        ocr_text = ocr_service.extract_text_from_pdf_images(file_bytes)
        cleaned_ocr = normalization_service.clean_text(ocr_text)

        final_text = cleaned_ocr if len(cleaned_ocr) > len(cleaned_digital) else cleaned_digital
        method = "pdf_ocr" if len(cleaned_ocr) > len(cleaned_digital) else "pdf_digital"

        return ExtractionResult(
            text=final_text,
            method=method,
            page_count=page_count,
            char_count=len(final_text),
            had_ocr_fallback=True,
        )

    # 3. Word Documents (.docx)
    if ext == ".docx" or "wordprocessingml" in mime:
        try:
            doc = docx.Document(io.BytesIO(file_bytes))
            paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
            for table in doc.tables:
                for row in table.rows:
                    row_cells = [c.text.strip() for c in row.cells if c.text.strip()]
                    if row_cells:
                        paragraphs.append(" | ".join(row_cells))
            raw_text = "\n\n".join(paragraphs)
            cleaned = normalization_service.clean_text(raw_text)
            return ExtractionResult(
                text=cleaned,
                method="docx",
                page_count=1,
                char_count=len(cleaned),
            )
        except Exception as exc:
            logger.error("DOCX extraction failed: %s", exc)
            return ExtractionResult(text="", method="empty", page_count=1, char_count=0)

    # 4. Images (PNG, JPG, TIFF, etc.)
    if ext in (".png", ".jpg", ".jpeg", ".tiff", ".tif", ".bmp") or "image/" in mime:
        if not enable_ocr:
            return ExtractionResult(
                text="",
                method="empty",
                page_count=1,
                char_count=0,
                had_ocr_fallback=False,
            )
        ocr_text = ocr_service.run_ocr_on_image_bytes(file_bytes)
        cleaned = normalization_service.clean_text(ocr_text)
        return ExtractionResult(
            text=cleaned,
            method="ocr_image",
            page_count=1,
            char_count=len(cleaned),
            had_ocr_fallback=True,
        )

    # 5. Fallback for unrecognized formats
    return ExtractionResult(
        text="",
        method="empty",
        page_count=1,
        char_count=0,
    )
