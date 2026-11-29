"""
PARASITE Backend — Schema Validation & Confidence Scoring
==========================================================
Validates AI-extracted fields against document-type schemas.
Computes a composite confidence score based on field completeness,
format integrity, and model reported confidence.
Determines whether a document proceeds as 'processed' or requires 'review_required'.
"""

import re
from dataclasses import dataclass, field
from typing import Any


@dataclass
class ValidationResult:
    is_valid: bool
    status: str  # "processed" | "review_required"
    confidence_score: float
    validation_errors: list[str] = field(default_factory=list)
    cleaned_fields: dict[str, Any] = field(default_factory=dict)


# Required fields per category for a document to be considered complete
SCHEMA_REQUIREMENTS: dict[str, list[str]] = {
    "Invoice": ["vendor_name", "invoice_number", "total_amount"],
    "Certificate": ["recipient_name", "issuing_organization"],
    "Report": ["title"],
    "Application": ["applicant_name"],
    "Identity": ["holder_name"],
    "Other": [],
}


def _validate_amount(amount_val: Any) -> bool:
    """Check if an amount value looks like a valid monetary amount."""
    if amount_val is None:
        return False
    val_str = str(amount_val).replace(",", "").replace("$", "").replace("₹", "").replace("€", "").strip()
    try:
        float(val_str)
        return True
    except ValueError:
        return False


def _validate_date(date_val: Any) -> bool:
    """Check if a date string resembles a plausible date."""
    if not date_val or str(date_val).upper() == "UNKNOWN":
        return False
    # Accepts YYYY-MM-DD, DD/MM/YYYY, Month DD, YYYY, etc.
    return bool(re.search(r"\d{1,4}[-/\s]\d{1,2}[-/\s]\d{2,4}|[A-Za-z]+\s+\d{1,2},?\s+\d{4}", str(date_val)))


def validate_and_score(
    document_type: str,
    extracted_fields: dict[str, Any],
    ai_confidence: float,
    confidence_threshold: float = 0.60,
) -> ValidationResult:
    """
    Validate extracted fields against category schemas and calculate
    a composite confidence score.
    """
    errors: list[str] = []
    cleaned: dict[str, Any] = dict(extracted_fields or {})
    required = SCHEMA_REQUIREMENTS.get(document_type, [])

    # 1. Check required field presence and non-emptiness
    present_required_count = 0
    for req_field in required:
        val = cleaned.get(req_field)
        if val and str(val).strip() and str(val).upper() != "UNKNOWN":
            present_required_count += 1
        else:
            errors.append(f"Missing or empty required field: '{req_field}'")

    completeness_score = (
        present_required_count / len(required) if required else 0.8
    )

    # 2. Format validation bonus/penalties
    format_score = 0.8
    if document_type == "Invoice":
        if "total_amount" in cleaned:
            if _validate_amount(cleaned["total_amount"]):
                format_score += 0.1
            else:
                errors.append("Invalid or unparseable 'total_amount'")
                format_score -= 0.3
        if "invoice_date" in cleaned and _validate_date(cleaned["invoice_date"]):
            format_score += 0.1

    format_score = max(0.0, min(1.0, format_score))

    # 3. Composite score calculation
    # 50% AI confidence + 35% field completeness + 15% format integrity
    composite_confidence = (
        (ai_confidence * 0.50) +
        (completeness_score * 0.35) +
        (format_score * 0.15)
    )
    composite_confidence = round(max(0.0, min(1.0, composite_confidence)), 2)

    # 4. Status determination
    # Must meet >= confidence_threshold composite score and have no critical missing required fields
    has_critical_missing = present_required_count < len(required) and len(required) > 0
    threshold = max(0.0, min(1.0, float(confidence_threshold)))
    is_acceptable = composite_confidence >= threshold and not has_critical_missing

    target_status = "processed" if is_acceptable else "review_required"

    return ValidationResult(
        is_valid=is_acceptable,
        status=target_status,
        confidence_score=composite_confidence,
        validation_errors=errors,
        cleaned_fields=cleaned,
    )
