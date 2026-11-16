"""
PARASITE Backend — Text Normalization Service
===============================================
Cleans, normalizes, and prepares raw extracted text or OCR output
for reliable parsing and LLM context window ingestion.
"""

import re
import unicodedata


def clean_text(raw_text: str | None, max_length: int = 8000) -> str:
    """
    Clean and normalize raw text:
    - Normalizes Unicode representations (NFKC).
    - Removes unprintable control characters while preserving standard whitespace.
    - Replaces excessive consecutive blank lines with at most 2 newlines.
    - Replaces consecutive horizontal whitespace with a single space.
    - Truncates gracefully to max_length to fit LLM prompt constraints.
    """
    if not raw_text:
        return ""

    # Normalize Unicode characters
    text = unicodedata.normalize("NFKC", raw_text)

    # Remove non-printable control characters except \n, \r, \t
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]", " ", text)

    # Standardize line endings to \n
    text = text.replace("\r\n", "\n").replace("\r", "\n")

    # Collapse horizontal spaces/tabs
    text = re.sub(r"[ \t]+", " ", text)

    # Collapse more than 2 consecutive newlines
    text = re.sub(r"\n{3,}", "\n\n", text)

    text = text.strip()

    # Truncate if exceeding max length
    if len(text) > max_length:
        text = text[:max_length] + "\n...[truncated for processing]"

    return text
