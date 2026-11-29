"""
PARASITE Backend — AI Classification, Extraction, Embeddings & Generation Service
=================================================================================
Integrates with local Ollama LLMs across multiple capability tiers
(fast, balanced, max) plus dedicated embedding generation.

Includes deterministic regex/keyword fallback if Ollama is unreachable,
cooldown protection against repeated timeouts, and /nothink handling for
Qwen3 models.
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
_OLLAMA_COOLDOWN_SECONDS: float = 60.0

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

SUMMARIZE_SYSTEM_PROMPT = (
    "You are the PARASITE Document Summarization Engine. "
    "Provide a clear, factual 2-4 sentence summary of the document below, "
    "capturing the document type, main subject, key entities, dates, and amounts if present. "
    "Respond with plain text only."
)


@dataclass
class AIAnalysisResult:
    document_type: str
    confidence: float
    summary: str
    fields: dict[str, Any] = field(default_factory=dict)
    source: str = "ollama"  # "ollama" or "rule_based_fallback"
    raw_response: Optional[str] = None
    model_name: Optional[str] = None


def _ollama_base_url() -> str:
    return settings.ollama_base_url.rstrip("/")


def _ollama_timeout() -> httpx.Timeout:
    return httpx.Timeout(
        timeout=settings.ollama_timeout_seconds,
        connect=settings.ollama_connect_timeout,
    )


def _is_in_cooldown() -> bool:
    return time.time() < _ollama_cooldown_until


def _activate_cooldown() -> None:
    global _ollama_cooldown_until
    _ollama_cooldown_until = time.time() + _OLLAMA_COOLDOWN_SECONDS


def get_model_for_tier(tier: str = "fast") -> str:
    """Resolve a logical model tier ('fast', 'balanced', 'max', 'embed') to a configured model."""
    tier_map = {
        "fast": settings.ai_fast_model,
        "balanced": settings.ai_balanced_model,
        "max": settings.ai_max_model,
        "embed": settings.ai_embed_model,
    }
    return tier_map.get(tier.lower(), settings.ai_fast_model)


def _is_qwen3_model(model_name: str) -> bool:
    return "qwen3" in model_name.lower()


def _apply_nothink(prompt: str, model_name: str) -> str:
    """Append /nothink for Qwen3 models to disable reasoning/thinking tokens."""
    if _is_qwen3_model(model_name) and "/nothink" not in prompt:
        return f"{prompt.rstrip()}\n/nothink"
    return prompt


def _strip_thinking_tags(text: str) -> str:
    """Remove any <think>...</think> blocks if emitted despite /nothink."""
    cleaned = re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL)
    return cleaned.strip()


def check_ollama_health() -> dict[str, Any]:
    """
    Check Ollama server connectivity and verify availability of configured models
    via GET {ollama_base_url}/api/tags.
    """
    base_url = _ollama_base_url()
    configured_models = {
        "fast": settings.ai_fast_model,
        "balanced": settings.ai_balanced_model,
        "max": settings.ai_max_model,
        "embed": settings.ai_embed_model,
    }
    url = f"{base_url}/api/tags"

    try:
        response = httpx.get(url, timeout=_ollama_timeout())
        if response.status_code != 200:
            return {
                "healthy": False,
                "status": "error",
                "base_url": base_url,
                "available_models": [],
                "configured_models": configured_models,
                "missing_models": sorted(set(configured_models.values())),
                "cooldown_active": _is_in_cooldown(),
                "error": f"HTTP {response.status_code}",
            }

        payload = response.json()
        models_raw = payload.get("models", [])
        available_models = [m.get("name", "") for m in models_raw if m.get("name")]

        def _is_model_available(target: str) -> bool:
            return any(
                avail == target or avail.startswith(f"{target}:")
                for avail in available_models
            )

        missing_models = sorted(
            {m for m in configured_models.values() if m and not _is_model_available(m)}
        )

        return {
            "healthy": True,
            "status": "ok",
            "base_url": base_url,
            "available_models": available_models,
            "configured_models": configured_models,
            "missing_models": missing_models,
            "cooldown_active": _is_in_cooldown(),
            "error": None,
        }
    except (httpx.RequestError, httpx.TimeoutException) as req_err:
        return {
            "healthy": False,
            "status": "unavailable",
            "base_url": base_url,
            "available_models": [],
            "configured_models": configured_models,
            "missing_models": sorted(set(configured_models.values())),
            "cooldown_active": _is_in_cooldown(),
            "error": str(req_err)[:200],
        }
    except Exception as exc:
        return {
            "healthy": False,
            "status": "error",
            "base_url": base_url,
            "available_models": [],
            "configured_models": configured_models,
            "missing_models": sorted(set(configured_models.values())),
            "cooldown_active": _is_in_cooldown(),
            "error": str(exc)[:200],
        }


def _deterministic_fallback(text: str) -> AIAnalysisResult:
    """
    Deterministic rule-based classification and field extraction.
    Used when Ollama is unreachable, slow, or returns malformed responses.
    Guarantees the system operates without hard failures.
    """
    lower = text.lower()
    fields: dict[str, Any] = {}

    # Extract common patterns (Dates, Numbers, Amounts)
    date_match = re.search(
        r"\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2})\b", text
    )
    date_str = date_match.group(0) if date_match else None

    amount_match = re.search(
        r"[\$₹€£]\s*([\d,]+(?:\.\d{2})?)|\b(?:total|amount|due)[:\s]+[\$₹€£]?\s*([\d,]+(?:\.\d{2})?)",
        text,
        re.I,
    )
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


def analyze_document_text(
    text: str,
    tier: str = "fast",
    model: Optional[str] = None,
) -> AIAnalysisResult:
    """
    Perform AI classification and field extraction on document text.
    First tries the local Ollama LLM for the requested tier; falls back to
    deterministic rules on failure or active cooldown.
    """
    if not text or not text.strip():
        return AIAnalysisResult(
            document_type="Other",
            confidence=0.20,
            summary="Empty document with no readable text.",
            fields={},
            source="rule_based_fallback",
        )

    # If Ollama recently timed out, bypass to prevent long pipeline stalls
    if _is_in_cooldown():
        return _deterministic_fallback(text)

    selected_model = model or get_model_for_tier(tier)

    # Prepare truncated text snippet for LLM prompt
    snippet = text[: settings.ai_snippet_max_chars].strip()

    prompt = (
        f"{SYSTEM_PROMPT}\n\n"
        f"--- DOCUMENT TEXT BEGIN ---\n"
        f"{snippet}\n"
        f"--- DOCUMENT TEXT END ---\n\n"
        f"Provide the classification and extracted fields JSON:"
    )
    prompt = _apply_nothink(prompt, selected_model)

    try:
        url = f"{_ollama_base_url()}/api/generate"
        payload = {
            "model": selected_model,
            "prompt": prompt,
            "format": "json",
            "stream": False,
            "keep_alive": settings.ollama_keep_alive,
            "options": {
                "temperature": settings.ai_temperature,
                "num_predict": settings.ai_max_tokens,
            },
        }

        response = httpx.post(
            url,
            json=payload,
            timeout=_ollama_timeout(),
        )

        if response.status_code == 200:
            resp_json = response.json()
            raw_response_text = _strip_thinking_tags(resp_json.get("response", ""))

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
                model_name=selected_model,
            )

        logger.warning(
            "Ollama responded with HTTP %d: %s. Falling back to rule-based extraction.",
            response.status_code,
            response.text,
        )
        return _deterministic_fallback(text)

    except (httpx.RequestError, httpx.TimeoutException) as req_err:
        _activate_cooldown()
        logger.warning(
            "Ollama connection error (%s). Cooldown active for %.0fs; falling back to rule-based extraction.",
            req_err,
            _OLLAMA_COOLDOWN_SECONDS,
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


def get_embeddings(texts: list[str]) -> list[list[float]]:
    """
    Generate dense vector embeddings for a list of texts using
    POST {ollama_base_url}/api/embed with model=settings.ai_embed_model.
    Returns an empty list if input is empty or Ollama is unavailable.
    """
    if not texts:
        return []

    if _is_in_cooldown():
        logger.warning("Skipping embedding generation: Ollama cooldown is active.")
        return []

    embed_model = settings.ai_embed_model
    base_url = _ollama_base_url()

    try:
        url = f"{base_url}/api/embed"
        payload = {
            "model": embed_model,
            "input": texts,
            "keep_alive": settings.ollama_keep_alive,
        }
        response = httpx.post(url, json=payload, timeout=_ollama_timeout())

        if response.status_code == 200:
            data = response.json()
            embeddings = data.get("embeddings", [])
            return [[float(v) for v in vec] for vec in embeddings]

        # Fallback for older Ollama servers that expose /api/embeddings only
        if response.status_code == 404:
            legacy_url = f"{base_url}/api/embeddings"
            results: list[list[float]] = []
            for item in texts:
                legacy_resp = httpx.post(
                    legacy_url,
                    json={
                        "model": embed_model,
                        "prompt": item,
                        "keep_alive": settings.ollama_keep_alive,
                    },
                    timeout=_ollama_timeout(),
                )
                if legacy_resp.status_code != 200:
                    logger.warning(
                        "Ollama legacy embeddings HTTP %d: %s",
                        legacy_resp.status_code,
                        legacy_resp.text,
                    )
                    return []
                vec = legacy_resp.json().get("embedding", [])
                results.append([float(v) for v in vec])
            return results

        logger.warning(
            "Ollama embed endpoint returned HTTP %d: %s",
            response.status_code,
            response.text,
        )
        return []

    except (httpx.RequestError, httpx.TimeoutException) as req_err:
        _activate_cooldown()
        logger.warning(
            "Ollama embedding error (%s). Cooldown active for %.0fs.",
            req_err,
            _OLLAMA_COOLDOWN_SECONDS,
        )
        return []
    except Exception as exc:
        logger.error("Unexpected error generating embeddings: %s", exc)
        return []


def generate_response(
    system_prompt: str,
    user_message: str,
    context: str = "",
    tier: str = "balanced",
    model: Optional[str] = None,
    temperature: Optional[float] = None,
    max_tokens: Optional[int] = None,
) -> str:
    """
    Generate a response using POST {ollama_base_url}/api/generate with
    settings.ai_balanced_model (by default) and optional retrieved context.
    """
    if _is_in_cooldown():
        logger.warning("Skipping generate_response: Ollama cooldown is active.")
        return "AI service is temporarily unavailable. Please try again shortly."

    selected_model = model or get_model_for_tier(tier)

    prompt_parts: list[str] = []
    if system_prompt and system_prompt.strip():
        prompt_parts.append(system_prompt.strip())
    if context and context.strip():
        prompt_parts.append(
            f"--- CONTEXT BEGIN ---\n{context.strip()}\n--- CONTEXT END ---"
        )
    if user_message and user_message.strip():
        prompt_parts.append(f"User Request:\n{user_message.strip()}")

    prompt = _apply_nothink("\n\n".join(prompt_parts), selected_model)

    try:
        url = f"{_ollama_base_url()}/api/generate"
        payload = {
            "model": selected_model,
            "prompt": prompt,
            "stream": False,
            "keep_alive": settings.ollama_keep_alive,
            "options": {
                "temperature": (
                    temperature if temperature is not None else settings.ai_temperature
                ),
                "num_predict": (
                    max_tokens if max_tokens is not None else settings.ai_max_tokens
                ),
            },
        }

        response = httpx.post(url, json=payload, timeout=_ollama_timeout())

        if response.status_code == 200:
            raw = response.json().get("response", "")
            return _strip_thinking_tags(raw)

        logger.warning(
            "Ollama generate endpoint returned HTTP %d: %s",
            response.status_code,
            response.text,
        )
        return "Unable to generate a response from the AI service at this time."

    except (httpx.RequestError, httpx.TimeoutException) as req_err:
        _activate_cooldown()
        logger.warning(
            "Ollama generate error (%s). Cooldown active for %.0fs.",
            req_err,
            _OLLAMA_COOLDOWN_SECONDS,
        )
        return "AI service connection timed out. Please try again shortly."
    except Exception as exc:
        logger.error("Unexpected error in generate_response: %s", exc)
        return "An unexpected error occurred while generating the AI response."


def _deterministic_summary_fallback(text: str) -> str:
    """Create a concise extractive summary when Ollama is unavailable."""
    cleaned = re.sub(r"\s+", " ", text).strip()
    if not cleaned:
        return "Empty document with no readable text."
    if len(cleaned) <= 280:
        return cleaned
    return f"{cleaned[:277].rstrip()}..."


def summarize_document(
    text: str,
    tier: str = "fast",
    model: Optional[str] = None,
) -> str:
    """
    Generate a concise plain-text summary of a document using Ollama,
    with deterministic extractive fallback when Ollama is unavailable.
    """
    if not text or not text.strip():
        return "Empty document with no readable text."

    if _is_in_cooldown():
        return _deterministic_summary_fallback(text)

    selected_model = model or get_model_for_tier(tier)
    snippet = text[: settings.ai_snippet_max_chars].strip()

    prompt = (
        f"{SUMMARIZE_SYSTEM_PROMPT}\n\n"
        f"--- DOCUMENT TEXT BEGIN ---\n"
        f"{snippet}\n"
        f"--- DOCUMENT TEXT END ---\n\n"
        f"Summary:"
    )
    prompt = _apply_nothink(prompt, selected_model)

    try:
        url = f"{_ollama_base_url()}/api/generate"
        payload = {
            "model": selected_model,
            "prompt": prompt,
            "stream": False,
            "keep_alive": settings.ollama_keep_alive,
            "options": {
                "temperature": settings.ai_temperature,
                "num_predict": min(settings.ai_max_tokens, 512),
            },
        }

        response = httpx.post(url, json=payload, timeout=_ollama_timeout())

        if response.status_code == 200:
            raw = response.json().get("response", "")
            summary = _strip_thinking_tags(raw)
            if summary:
                return summary
            return _deterministic_summary_fallback(text)

        logger.warning(
            "Ollama summarize returned HTTP %d: %s",
            response.status_code,
            response.text,
        )
        return _deterministic_summary_fallback(text)

    except (httpx.RequestError, httpx.TimeoutException) as req_err:
        _activate_cooldown()
        logger.warning(
            "Ollama summarize error (%s). Cooldown active for %.0fs.",
            req_err,
            _OLLAMA_COOLDOWN_SECONDS,
        )
        return _deterministic_summary_fallback(text)
    except Exception as exc:
        logger.error("Unexpected error in summarize_document: %s", exc)
        return _deterministic_summary_fallback(text)
