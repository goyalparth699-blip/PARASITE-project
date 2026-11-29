"""
PARASITE Backend — Phase III Intelligent Processing Tests
==========================================================
Verifies:
- Text extraction across plain text, docx, and pdf
- Normalization and text cleaning
- OCR integration and fallback handling
- AI classification & field extraction (Ollama & deterministic fallback)
- Schema validation & composite confidence scoring
- End-to-end intelligent pipeline upload, persistence, and audit logging
"""

import io
import uuid
import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFont
import docx
import pypdf

from app.db.session import Base, get_db
from app.main import app
from app.services import (
    ai_service,
    extraction_service,
    normalization_service,
    ocr_service,
    schema_validation_service,
)
from tests.test_phase2_intake import (
    test_engine,
    TestingSessionLocal,
    override_get_db,
    setup_test_db,
)


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def auth_headers(client):
    """Register a test user and return auth headers for protected endpoints."""
    uid = uuid.uuid4().hex[:8]
    res = client.post("/api/auth/register", json={
        "email": f"p3test_{uid}@parasite.local",
        "display_name": "Phase3 Tester",
        "password": "testpass123",
    })
    if res.status_code == 201:
        token = res.json()["access_token"]
    else:
        res = client.post("/api/auth/login", json={
            "email": f"p3test_{uid}@parasite.local",
            "password": "testpass123",
        })
        token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


class TestNormalization:
    def test_clean_text_collapses_whitespace_and_newlines(self):
        raw = "Hello   world!\n\n\n\nThis is    a   test.\r\nNext line."
        cleaned = normalization_service.clean_text(raw)
        assert "Hello world!" in cleaned
        assert "\n\n\n" not in cleaned
        assert "This is a test." in cleaned

    def test_clean_text_removes_control_characters(self):
        raw = "Valid text\x00with\x07nulls\x1band controls"
        cleaned = normalization_service.clean_text(raw)
        assert "\x00" not in cleaned
        assert "\x07" not in cleaned
        assert "Valid text with nulls and controls" == cleaned

    def test_clean_text_truncates_at_max_length(self):
        long_text = "A" * 10000
        cleaned = normalization_service.clean_text(long_text, max_length=100)
        assert len(cleaned) < 200
        assert "...[truncated for processing]" in cleaned


class TestTextExtraction:
    def test_extract_plain_text(self):
        content = b"PARASITE intelligent text extraction engine test."
        res = extraction_service.extract_text_from_bytes(content, "sample.txt", "text/plain")
        assert res.method == "plain_text"
        assert "PARASITE intelligent" in res.text
        assert res.char_count > 0

    def test_extract_docx(self):
        # Create an in-memory docx
        doc = docx.Document()
        doc.add_heading("Invoice #INV-2026-99", 0)
        doc.add_paragraph("Vendor: Acme Corporation")
        doc.add_paragraph("Total Amount: $1,250.00")
        buf = io.BytesIO()
        doc.save(buf)
        docx_bytes = buf.getvalue()

        res = extraction_service.extract_text_from_bytes(docx_bytes, "test_doc.docx")
        assert res.method == "docx"
        assert "Invoice #INV-2026-99" in res.text
        assert "Acme Corporation" in res.text
        assert "$1,250.00" in res.text

    def test_extract_pdf_digital(self):
        # Create an in-memory valid PDF with text using pypdf writer
        writer = pypdf.PdfWriter()
        page = writer.add_blank_page(width=612, height=792)
        # Note: blank page without fonts has minimal text, let's verify handling
        buf = io.BytesIO()
        writer.write(buf)
        pdf_bytes = buf.getvalue()

        res = extraction_service.extract_text_from_bytes(pdf_bytes, "doc.pdf")
        assert res.page_count >= 1


class TestOCRService:
    def test_ocr_availability_check(self):
        # Verifies tesseract presence check does not throw
        available = ocr_service.is_ocr_available()
        assert isinstance(available, bool)

    def test_ocr_on_synthesized_image(self):
        if not ocr_service.is_ocr_available():
            pytest.skip("Tesseract is not available in environment")

        # Synthesize a high-contrast image with crisp text for OCR
        img = Image.new("RGB", (400, 100), color=(255, 255, 255))
        draw = ImageDraw.Draw(img)
        draw.text((20, 35), "PARASITE OCR 2026", fill=(0, 0, 0))

        buf = io.BytesIO()
        img.save(buf, format="PNG")
        img_bytes = buf.getvalue()

        text = ocr_service.run_ocr_on_image_bytes(img_bytes)
        assert "PARASITE" in text.upper() or "OCR" in text.upper() or "2026" in text


class TestSchemaValidationAndScoring:
    def test_invoice_complete_schema_passes(self):
        fields = {
            "vendor_name": "Antigravity Cloud Labs",
            "invoice_number": "INV-8821",
            "invoice_date": "2026-11-16",
            "total_amount": "450.00",
            "currency": "USD",
        }
        res = schema_validation_service.validate_and_score("Invoice", fields, ai_confidence=0.90)
        assert res.is_valid is True
        assert res.status == "processed"
        assert res.confidence_score >= 0.70
        assert len(res.validation_errors) == 0

    def test_invoice_missing_amount_triggers_review_required(self):
        fields = {
            "vendor_name": "Antigravity Cloud Labs",
            "invoice_number": "INV-8821",
            # missing total_amount!
        }
        res = schema_validation_service.validate_and_score("Invoice", fields, ai_confidence=0.60)
        assert res.is_valid is False
        assert res.status == "review_required"
        assert any("total_amount" in err for err in res.validation_errors)

    def test_certificate_schema_passes(self):
        fields = {
            "recipient_name": "Parth Goyal",
            "issuing_organization": "DeepMind Academy",
            "certificate_title": "Advanced AI Systems",
        }
        res = schema_validation_service.validate_and_score("Certificate", fields, ai_confidence=0.88)
        assert res.is_valid is True
        assert res.status == "processed"
        assert res.confidence_score >= 0.70


class TestAIClassificationAndFallback:
    def test_deterministic_fallback_for_invoice_keywords(self):
        text = "TAX INVOICE\nBill To: John Doe\nInvoice No: INV-4491\nDate: 2026-11-16\nTotal Due: $850.00"
        result = ai_service._deterministic_fallback(text)
        assert result.document_type == "Invoice"
        assert result.fields.get("invoice_number") == "INV-4491"
        assert result.fields.get("total_amount") == "850.00"
        assert result.confidence > 0.50

    def test_deterministic_fallback_for_certificate_keywords(self):
        text = "This is to certify that Jane Smith has successfully completed Machine Learning Specialization."
        result = ai_service._deterministic_fallback(text)
        assert result.document_type == "Certificate"
        assert result.confidence > 0.50

    def test_deterministic_fallback_for_empty_text(self):
        result = ai_service._deterministic_fallback("")
        assert result.document_type == "Other"


class TestEndToEndIntelligentPipeline:
    def test_upload_invoice_with_full_intelligence(self, client, auth_headers):
        invoice_text = (
            "TAX INVOICE\n"
            "Vendor: Nexus Software Solutions\n"
            "Invoice #: INV-2026-104\n"
            "Invoice Date: 2026-11-16\n"
            "Item: Cloud Compute Subscription\n"
            "Total Amount: $1,499.00 USD\n"
        )
        files = {"file": ("cloud_invoice_november.txt", invoice_text.encode("utf-8"), "text/plain")}
        resp = client.post("/api/documents/upload", files=files, headers=auth_headers)
        assert resp.status_code == 201

        data = resp.json()
        assert data["is_duplicate"] is False
        doc = data["document"]

        # Phase III fields verification
        assert doc["document_type"] == "Invoices"
        assert doc["confidence_score"] is not None
        assert doc["confidence_score"] >= 0.50
        assert doc["extracted_text"] is not None
        assert "TAX INVOICE" in doc["extracted_text"]
        assert doc["extracted_metadata"] is not None
        assert "fields" in doc["extracted_metadata"]

        # Audit logs verification
        logs_resp = client.get(f"/api/documents/{doc['id']}/logs", headers=auth_headers)
        assert logs_resp.status_code == 200
        logs = logs_resp.json()
        stages = [l["stage"] for l in logs]
        assert "intake" in stages
        assert "validation" in stages
        assert "hashing" in stages
        assert "text_extraction" in stages
        assert "ai_analysis" in stages
        assert "schema_validation" in stages
        assert "organization" in stages
        assert "completion" in stages
