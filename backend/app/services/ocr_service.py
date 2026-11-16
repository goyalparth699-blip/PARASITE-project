"""
PARASITE Backend — OCR Service
================================
Extracts text from scanned documents and image files using Tesseract OCR.
Supports image formats (PNG, JPG, TIFF, BMP) and image-based PDFs.
"""

import io
import logging
import os
from pathlib import Path
from typing import Optional

from PIL import Image, ImageOps
import pytesseract

from app.core.config import settings

logger = logging.getLogger("parasite.ocr")

# Configure tesseract executable path if configured
if settings.tesseract_cmd and os.path.exists(settings.tesseract_cmd):
    pytesseract.pytesseract.tesseract_cmd = settings.tesseract_cmd


def is_ocr_available() -> bool:
    """Check if Tesseract OCR binary is reachable and operational."""
    try:
        pytesseract.get_tesseract_version()
        return True
    except Exception as exc:
        logger.warning("Tesseract OCR is not available: %s", exc)
        return False


def run_ocr_on_image_bytes(image_bytes: bytes) -> str:
    """
    Run Tesseract OCR on raw image bytes.
    Applies image preprocessing (grayscale conversion, contrast enhancement)
    before OCR to maximize character recognition accuracy.
    """
    if not is_ocr_available():
        logger.warning("Tesseract not installed or available on PATH. Skipping OCR.")
        return ""

    try:
        image = Image.open(io.BytesIO(image_bytes))

        # Convert palette/RGBA images to RGB then Grayscale for better OCR contrast
        if image.mode in ("RGBA", "LA", "P"):
            image = image.convert("RGB")
        image = ImageOps.grayscale(image)

        # Enhance contrast
        image = ImageOps.autocontrast(image)

        text = pytesseract.image_to_string(image, lang="eng", config="--psm 1")
        return text.strip()
    except Exception as exc:
        logger.error("OCR execution failed on image: %s", exc)
        return ""


def run_ocr_on_image_file(file_path: Path) -> str:
    """Run OCR on a local image file."""
    if not file_path.exists():
        return ""
    try:
        data = file_path.read_bytes()
        return run_ocr_on_image_bytes(data)
    except Exception as exc:
        logger.error("Failed to read image for OCR from %s: %s", file_path, exc)
        return ""


def extract_text_from_pdf_images(pdf_bytes: bytes) -> str:
    """
    Fallback for scanned PDFs without a digital text layer:
    Extracts embedded raster images from each PDF page and runs OCR.
    """
    if not is_ocr_available():
        return ""

    try:
        import pypdf
        reader = pypdf.PdfReader(io.BytesIO(pdf_bytes))
        ocr_fragments: list[str] = []

        for page_idx, page in enumerate(reader.pages):
            for img_file in page.images:
                try:
                    img_text = run_ocr_on_image_bytes(img_file.data)
                    if img_text:
                        ocr_fragments.append(img_text)
                except Exception as img_exc:
                    logger.debug("Failed to OCR image on PDF page %d: %s", page_idx, img_exc)

        return "\n\n".join(ocr_fragments).strip()
    except Exception as exc:
        logger.warning("Failed to extract embedded images from PDF for OCR: %s", exc)
        return ""
