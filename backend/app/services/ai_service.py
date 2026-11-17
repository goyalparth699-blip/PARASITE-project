"""
PARASITE Backend — AI Classification & Extraction Service
==========================================================
Integrates with local Ollama LLM (Qwen 3.5 9.2B / Sulphur-2-base)
to perform document classification, structured information extraction,
and metadata summarization.

Includes deterministic regex/keyword fallback if Ollama is unreachable.
"""

import json
import logging
import re
import time
from dataclasses import dataclass, field
from typing import Any, Optional

import httpx

from app.core.config import settings

logger = logging.getLogger("parasite.ai")

_ollama_cooldown_until: float = 0.0

SYSTEM_PROMPT = """You are the PARASITE Intelligent Document Automation AI Engine.
Your task is to analyze document text, classify the document into exactly one category, and extract key structured fields.

Valid categories:
- "Invoice": Invoices, bills, receipts, purchase orders, statements of account.
- "Certificate": Academic degrees, training certificates, diplomas, awards, participation credentials.
- "Report": Technical reports, project audits, financial evaluations, academic papers, status updates.
- "Application": Form submissions, job applications, loan requests, visa/admission forms.
- "Identity": Passports, driver's licenses, national ID cards, employee badges, citizen cards.
- "Other": Any document that does not clearly fit the above categories.

Respond ONLY with a valid JSON object with this exact structure:
{
  "document_type": "Invoice" | "Certificate" | "Report" | "Application" | "Identity" | "Other",
  "confidence": 0.0 to 1.0,
  "summary": "Concise 1-2 sentence description of the document contents",
  "fields": {
    // For Invoice: vendor_name, invoice_number, invoice_date, total_amount, currency
    // For Certificate: recipient_name, issuing_organization, certificate_title, issue_date
    // For Report: title, author_or_organization, date, topic_or_subject
    // For Application: applicant_name, application_type, submission_date
    // For Identity: holder_name, document_id_number, document_type_name
    // For Other: summary, key_entities
  }
}
"""


@dataclass
class AIAnalysisResult:
    document_type: str
    confidence: float
    summary: str
    fields: dict[str, Any] = field(default_factory=dict)
    source: str = "ollama"  # "ollama" or "rule_based_fallback"
    raw_response: Optional[str] = None


def _deterministic_fallback(text: str) -> AIAnalysisResult:
    """
    Deterministic rule-based classification and field extraction.
    Used when Ollama is unreachable, slow, or returns malformed responses.
    Guarantees the system operates without hard failures.
    """
    lower = text.lower()
    fields: dict[str, Any] = {}

    # Extract common patterns (Dates, Numbers, Amounts)
    date_match = re.search(r"\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2})\b", text)
    date_str = date_match.group(0) if date_match else None

    amount_match = re.search(r"[\$₹€£]\s*([\d,]+(?:\.\d{2})?)|\b(?:total|amount|due)[:\s]+[\$₹€£]?\s*([\d,]+(?:\.\d{2})?)", text, re.I)
    amount_str = None
    if amount_match:
        amount_str = amount_match.group(1) or amount_match.group(2)

    # 1. Invoice detection
    if any(k in lower for k in ("invoice", "bill to", "tax invoice", "receipt", "amount due", "subtotal", "total due")):
        inv_no_match = re.search(r"(?:invoice|inv)\s*(?:no\.?|number|#)[:\s]*([A-Za-z0-9-_]+)", text, re.I)
        if not inv_no_match:
            inv_no_match = re.search(r"\binvoice[:\s#]+([A-Za-z0-9-_]+)", text, re.I)
        fields = {
            "vendor_name": "Detected Vendor",
            "invoice_number": inv_no_match.group(1) if inv_no_match else "UNKNOWN",
            "invoice_date": date_str or "UNKNOWN",
            "total_amount": amount_str or "0.00",
            "currency": "USD" if "$" in text else "INR" if "₹" in text else "EUR" if "€" in text else "UNKNOWN",
        }
        return AIAnalysisResult(
            document_type="Invoice",
            confidence=0.55,
            summary="Classified as Invoice based on transactional keywords and total amount.",
            fields=fields,
            source="rule_based_fallback",
        )

    # 2. Certificate detection
    if any(k in lower for k in ("certificate", "certify", "certifies that", "awarded to", "has completed", "diploma")):
        fields = {
            "recipient_name": "Recipient",
            "issuing_organization": "Issuing Organization",
            "certificate_title": "Certificate of Completion",
            "issue_date": date_str or "UNKNOWN",
        }
        return AIAnalysisResult(
            document_type="Certificate",
            confidence=0.55,
            summary="Classified as Certificate based on completion/award phrasing.",
            fields=fields,
            source="rule_based_fallback",
        )

    # 3. Report detection
    if any(k in lower for k in ("report", "executive summary", "analysis", "audit", "findings", "quarterly")):
        fields = {
            "title": "Document Report",
            "author_or_organization": "Organization",
            "date": date_str or "UNKNOWN",
            "topic_or_subject": "General Analysis",
        }
        return AIAnalysisResult(
            document_type="Report",
            confidence=0.50,
            summary="Classified as Report based on structured headings and findings.",
            fields=fields,
            source="rule_based_fallback",
        )

    # 4. Identity detection
    if any(k in lower for k in ("passport", "driving license", "national identity", "identity card", "aadhaar", "ssn")):
        fields = {
            "holder_name": "Cardholder",
            "document_id_number": "ID-UNKNOWN",
            "document_type_name": "Identification Document",
        }
        return AIAnalysisResult(
            document_type="Identity",
            confidence=0.55,
            summary="Classified as Identity Document based on credentials keywords.",
            fields=fields,
            source="rule_based_fallback",
        )

    # 5. Application detection
    if any(k in lower for k in ("application", "applicant", "applied for", "admission form", "registration form")):
        fields = {
            "applicant_name": "Applicant",
            "application_type": "General Application",
            "submission_date": date_str or "UNKNOWN",
        }
        return AIAnalysisResult(
            document_type="Application",
            confidence=0.50,
            summary="Classified as Application based on form registration markers.",
            fields=fields,
            source="rule_based_fallback",
        )

    # 6. Default to Other
    return AIAnalysisResult(
        document_type="Other",
        confidence=0.40,
        summary="General document content without specific high-confidence category markers.",
        fields={"summary": "Unclassified document", "char_count": len(text)},
        source="rule_based_fallback",
    )


def analyze_document_text(text: str) -> AIAnalysisResult:
    """
    Perform AI classification and field extraction on document text.
    First tries the local Ollama LLM; falls back to deterministic rules on failure.
    """
    global _ollama_cooldown_until

    if not text or not text.strip():
        return AIAnalysisResult(
            document_type="Other",
            confidence=0.20,
            summary="Empty document with no readable text.",
            fields={},
            source="rule_based_fallback",
        )

    # If Ollama recently timed out, bypass to prevent long pipeline stalls
    if time.time() < _ollama_cooldown_until:
        return _deterministic_fallback(text)

    # Prepare truncated text snippet for LLM prompt (up to 4000 characters)
    snippet = text[:4000].strip()

    prompt = (
        f"{SYSTEM_PROMPT}\n\n"
        f"--- DOCUMENT TEXT BEGIN ---\n"
        f"{snippet}\n"
        f"--- DOCUMENT TEXT END ---\n\n"
        f"Provide the classification and extracted fields JSON:"
    )

    try:
        url = f"{settings.ollama_base_url.rstrip('/')}/api/generate"
        payload = {
            "model": settings.ollama_model,
            "prompt": prompt,
            "format": "json",
            "stream": False,
            "options": {
                "temperature": 0.1,  # Low temperature for deterministic factual extraction
                "num_predict": 512,
            },
        }

        response = httpx.post(
            url,
            json=payload,
            timeout=httpx.Timeout(timeout=10.0, connect=2.0),
        )

        if response.status_code == 200:
            resp_json = response.json()
            raw_response_text = resp_json.get("response", "").strip()

            # Parse JSON from model output
            parsed = json.loads(raw_response_text)

            doc_type = parsed.get("document_type", "Other")
            # Normalize doc_type casing
            valid_types = {
                "invoice": "Invoice",
                "certificate": "Certificate",
                "report": "Report",
                "application": "Application",
                "identity": "Identity",
                "other": "Other",
            }
            normalized_type = valid_types.get(str(doc_type).lower(), "Other")

            confidence = float(parsed.get("confidence", 0.75))
            confidence = max(0.0, min(1.0, confidence))

            summary = parsed.get("summary", f"{normalized_type} document analyzed by Ollama.")
            extracted_fields = parsed.get("fields", {})
            if not isinstance(extracted_fields, dict):
                extracted_fields = {}

            return AIAnalysisResult(
                document_type=normalized_type,
                confidence=confidence,
                summary=summary,
                fields=extracted_fields,
                source="ollama",
                raw_response=raw_response_text,
            )
        else:
            logger.warning(
                "Ollama responded with HTTP %d: %s. Falling back to rule-based extraction.",
                response.status_code,
                response.text,
            )
            return _deterministic_fallback(text)

    except (httpx.RequestError, httpx.TimeoutException) as req_err:
        _ollama_cooldown_until = time.time() + 60.0
        logger.warning(
            "Ollama connection error (%s). Cooldown active for 60s; falling back to rule-based extraction.",
            req_err,
        )
        return _deterministic_fallback(text)
    except (json.JSONDecodeError, ValueError) as json_err:
        logger.warning(
            "Failed to parse JSON from Ollama response (%s). Falling back to rule-based extraction.",
            json_err,
        )
        return _deterministic_fallback(text)
    except Exception as exc:
        logger.error(
            "Unexpected error in AI extraction service: %s. Using rule-based fallback.",
            exc,
        )
        return _deterministic_fallback(text)
