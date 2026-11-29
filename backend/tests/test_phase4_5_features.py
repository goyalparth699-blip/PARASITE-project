"""
PARASITE Backend — Phase IV & V End-to-End Integration & Isolation Tests
=========================================================================
Verifies:
- Diagnostics v2.0 & OAuth CSRF/provider guards
- Strict multi-user isolation across documents, search, chat, comparisons,
  workflows, notifications, relationships, insights, and audit logs
- Null-user_id document visibility fix
- Pipeline settings wiring (enable_ocr, enable_ai, detect_duplicates, confidence_threshold)
- Semantic search (pgvector + Ollama embeddings or mocked vectors), RAG chat,
  document comparisons, workflow automation, notifications, and insights
- Cleans up all synthetic records created during the test run
"""

import uuid
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.db.session import SessionLocal
from app.main import app
from app.models.audit_event import AuditEvent
from app.models.chat import ChatConversation, ChatMessage
from app.models.document import Document
from app.models.document_chunk import DocumentChunk
from app.models.document_comparison import DocumentComparison
from app.models.document_relationship import DocumentRelationship
from app.models.notification import Notification
from app.models.processing_log import ProcessingLog
from app.models.user import User
from app.models.user_setting import UserSetting
from app.models.watched_folder import WatchedFolder
from app.models.workflow import Workflow, WorkflowExecution

client = TestClient(app)


def _register_test_user(prefix: str = "p45") -> tuple[str, uuid.UUID]:
    uid = uuid.uuid4().hex[:8]
    email = f"{prefix}_{uid}@test.parasite.local"
    resp = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "display_name": f"Tester {uid}",
            "password": "TestPassword123!",
        },
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    return data["access_token"], uuid.UUID(data["user"]["id"])


def _cleanup_users(user_ids: list[uuid.UUID]) -> None:
    db = SessionLocal()
    try:
        for uid in user_ids:
            doc_ids = [
                row[0]
                for row in db.query(Document.id).filter(Document.user_id == uid).all()
            ]
            if doc_ids:
                db.query(ProcessingLog).filter(
                    ProcessingLog.document_id.in_(doc_ids)
                ).delete(synchronize_session=False)
                db.query(WorkflowExecution).filter(
                    WorkflowExecution.document_id.in_(doc_ids)
                ).delete(synchronize_session=False)
                db.query(DocumentChunk).filter(
                    DocumentChunk.document_id.in_(doc_ids)
                ).delete(synchronize_session=False)

            wf_ids = [
                row[0]
                for row in db.query(Workflow.id).filter(Workflow.user_id == uid).all()
            ]
            if wf_ids:
                db.query(WorkflowExecution).filter(
                    WorkflowExecution.workflow_id.in_(wf_ids)
                ).delete(synchronize_session=False)

            db.query(DocumentRelationship).filter(
                DocumentRelationship.user_id == uid
            ).delete(synchronize_session=False)
            db.query(DocumentComparison).filter(
                DocumentComparison.user_id == uid
            ).delete(synchronize_session=False)
            db.query(Notification).filter(
                Notification.user_id == uid
            ).delete(synchronize_session=False)
            db.query(AuditEvent).filter(
                AuditEvent.user_id == uid
            ).delete(synchronize_session=False)
            conv_ids = [
                row[0]
                for row in db.query(ChatConversation.id)
                .filter(ChatConversation.user_id == uid)
                .all()
            ]
            if conv_ids:
                db.query(ChatMessage).filter(
                    ChatMessage.conversation_id.in_(conv_ids)
                ).delete(synchronize_session=False)
                db.query(ChatConversation).filter(
                    ChatConversation.id.in_(conv_ids)
                ).delete(synchronize_session=False)
            db.query(Workflow).filter(Workflow.user_id == uid).delete(synchronize_session=False)
            db.query(WatchedFolder).filter(WatchedFolder.user_id == uid).delete(synchronize_session=False)
            db.query(Document).filter(Document.user_id == uid).delete(synchronize_session=False)
            db.query(UserSetting).filter(
                UserSetting.key == f"user_preferences_{uid}"
            ).delete(synchronize_session=False)
            db.query(User).filter(User.id == uid).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


def test_health_and_oauth_security():
    """Verify v2.0 health diagnostics, OAuth providers, CSRF check, and OAuth password guard."""
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["version"] == "2.0.0"

    diag = client.get("/health/diagnostics")
    assert diag.status_code == 200
    names = {s["name"] for s in diag.json()["services"]}
    assert {"postgresql", "ollama", "tesseract"}.issubset(names)

    providers = client.get("/api/auth/oauth/providers")
    assert providers.status_code == 200
    assert "google" in providers.json()
    assert providers.json()["apple"] is False

    # Google callback without valid CSRF state must fail with 400
    bad_cb = client.get("/api/auth/google/callback?code=fake&state=invalid_csrf_state")
    assert bad_cb.status_code == 400
    assert "CSRF" in bad_cb.json()["detail"]

    # OAuth-only user cannot call change-password or password login
    db = SessionLocal()
    oauth_uid = uuid.uuid4()
    try:
        from app.core.security import create_access_token

        oauth_user = User(
            id=oauth_uid,
            email=f"oauth_{oauth_uid.hex[:6]}@test.parasite.local",
            display_name="OAuth Only",
            password_hash=None,
            auth_provider="google",
            auth_provider_id="google-sub-123",
        )
        db.add(oauth_user)
        db.commit()

        token = create_access_token(subject=str(oauth_uid))
        resp = client.post(
            "/api/auth/change-password",
            json={"current_password": "anything", "new_password": "newPassword123"},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert resp.status_code == 400
        assert "OAuth-only" in resp.json()["detail"]
    finally:
        db.query(User).filter(User.id == oauth_uid).delete(synchronize_session=False)
        db.commit()
        db.close()


def test_null_user_id_document_not_visible_to_users():
    """Documents with user_id=None must NOT be leaked to authenticated users."""
    token, uid = _register_test_user("nullcheck")
    db = SessionLocal()
    orphan_id = uuid.uuid4()
    try:
        orphan = Document(
            id=orphan_id,
            user_id=None,
            original_filename="orphan_secret.txt",
            status="processed",
        )
        db.add(orphan)
        db.commit()

        resp = client.get(
            f"/api/documents/{orphan_id}",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert resp.status_code == 404
    finally:
        db.query(Document).filter(Document.id == orphan_id).delete(synchronize_session=False)
        db.commit()
        db.close()
        _cleanup_users([uid])


def test_pipeline_respects_user_settings():
    """Verify detect_duplicates, enable_ai, and confidence_threshold settings alter pipeline behavior."""
    token, uid = _register_test_user("settings_pipe")
    headers = {"Authorization": f"Bearer {token}"}
    try:
        # Disable duplicate detection & AI, set threshold to 0.99
        upd = client.put(
            "/api/settings",
            json={
                "detect_duplicates": False,
                "enable_ai": False,
                "enable_ocr": False,
                "confidence_threshold": 0.99,
            },
            headers=headers,
        )
        assert upd.status_code == 200

        content = (
            b"INVOICE #INV-777\nVendor: Acme Corp\n"
            b"Date: 2026-10-01\nTotal Amount: $125.00\n"
        )
        r1 = client.post(
            "/api/documents/upload",
            files={"file": ("invoice_settings_1.txt", content, "text/plain")},
            headers=headers,
        )
        assert r1.status_code == 201
        d1 = r1.json()["document"]
        # Since threshold=0.99 and enable_ai=False (fallback conf ~0.55), must require review
        assert d1["status"] == "review_required"
        assert d1["extracted_metadata"]["classification_source"] == "rule_based_fallback"

        # Upload exact same bytes with detect_duplicates=False -> should NOT mark duplicate
        r2 = client.post(
            "/api/documents/upload",
            files={"file": ("invoice_settings_2.txt", content, "text/plain")},
            headers=headers,
        )
        assert r2.status_code == 201
        assert r2.json()["is_duplicate"] is False
    finally:
        _cleanup_users([uid])


def test_phase_iv_v_workflows_search_chat_compare_and_isolation():
    """Full Phase IV/V end-to-end test + User A vs User B isolation."""
    token_a, uid_a = _register_test_user("user_a")
    token_b, uid_b = _register_test_user("user_b")
    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # Deterministic 768-d embedding stub so test never flakes if Ollama is busy
    fake_vec_1 = [0.1] + [0.0] * 767
    fake_vec_2 = [0.09] + [0.01] + [0.0] * 766

    try:
        # 1. User A creates an automation workflow that tags Invoices
        wf_resp = client.post(
            "/api/workflows",
            json={
                "name": "Tag Invoices Automatically",
                "description": "Applies finance tag to all invoices",
                "conditions": {"document_type": "Invoices"},
                "actions": {"tag": "finance-reviewed", "auto_approve": True},
                "is_active": True,
            },
            headers=headers_a,
        )
        assert wf_resp.status_code == 201
        wf_id = wf_resp.json()["id"]

        # Disable AI for fast deterministic upload while mocking embeddings & chat generation
        client.put("/api/settings", json={"enable_ai": False}, headers=headers_a)

        with (
            patch(
                "app.services.embedding_service.get_embeddings",
                side_effect=lambda texts: [fake_vec_1 for _ in texts],
            ),
            patch(
                "app.services.ai_service.generate_response",
                return_value="Based on invoice_acme_1.txt, the total amount due is $250.00.",
            ),
        ):
            inv_1 = (
                b"INVOICE #ACME-101\nVendor: Acme Solutions\n"
                b"Date: 2026-11-01\nTotal Amount: $250.00\n"
            )
            inv_2 = (
                b"INVOICE #ACME-102\nVendor: Acme Solutions\n"
                b"Date: 2026-11-15\nTotal Amount: $390.00\n"
            )

            u1 = client.post(
                "/api/documents/upload",
                files={"file": ("invoice_acme_1.txt", inv_1, "text/plain")},
                headers=headers_a,
            )
            assert u1.status_code == 201
            doc_1 = u1.json()["document"]

            u2 = client.post(
                "/api/documents/upload",
                files={"file": ("invoice_acme_2.txt", inv_2, "text/plain")},
                headers=headers_a,
            )
            assert u2.status_code == 201
            doc_2 = u2.json()["document"]

            # Workflow should have executed & tagged both invoices
            assert "finance-reviewed" in (doc_1["extracted_metadata"].get("tags") or [])
            assert doc_1["status"] == "processed"

            execs = client.get(f"/api/workflows/{wf_id}/executions", headers=headers_a)
            assert execs.status_code == 200
            assert len(execs.json()) >= 2

            # Relationships should have auto-linked doc_1 and doc_2 (same_vendor)
            rels = client.get(f"/api/documents/{doc_1['id']}/relationships", headers=headers_a)
            assert rels.status_code == 200
            assert any(
                r["related_document"] and r["related_document"]["id"] == doc_2["id"]
                for r in rels.json()
            )

            # Notifications should exist for User A
            notifs = client.get("/api/notifications", headers=headers_a)
            assert notifs.status_code == 200
            assert len(notifs.json()) >= 2
            unread = client.get("/api/notifications/count", headers=headers_a)
            assert unread.json()["count"] >= 2

            first_notif_id = notifs.json()[0]["id"]
            assert (
                client.post(f"/api/notifications/{first_notif_id}/read", headers=headers_a).status_code
                == 200
            )
            assert client.post("/api/notifications/read-all", headers=headers_a).status_code == 200
            assert client.get("/api/notifications/count", headers=headers_a).json()["count"] == 0

            # Semantic search returns User A's documents
            sr = client.get("/api/search?q=Acme+invoice", headers=headers_a)
            assert sr.status_code == 200
            assert len(sr.json()) >= 1

            # RAG Chat conversation + message with citations
            conv_resp = client.post(
                "/api/chat/conversations",
                json={"title": "Acme Q&A"},
                headers=headers_a,
            )
            assert conv_resp.status_code == 200
            conv_id = conv_resp.json()["id"]

            msg_resp = client.post(
                f"/api/chat/conversations/{conv_id}/messages",
                json={"message": "What is the Acme invoice total?"},
                headers=headers_a,
            )
            assert msg_resp.status_code == 200
            msg_data = msg_resp.json()
            assert msg_data["role"] == "assistant"
            assert "250.00" in msg_data["content"]
            assert len(msg_data["document_references"]) >= 1

            # Document Comparison returns Record<field, {a, b}> shape matching frontend
            comp_resp = client.post(
                "/api/comparisons",
                json={"document_a_id": doc_1["id"], "document_b_id": doc_2["id"]},
                headers=headers_a,
            )
            assert comp_resp.status_code == 200
            comp = comp_resp.json()
            assert isinstance(comp["result"]["field_diffs"], dict)
            assert "document_type" in comp["result"]["field_diffs"]
            assert "a" in comp["result"]["field_diffs"]["document_type"]

            # Insights & Audit endpoints return real user-scoped data
            ins = client.get("/api/insights", headers=headers_a)
            assert ins.status_code == 200
            assert ins.json()["total_documents"] == 2

            audit = client.get("/api/audit", headers=headers_a)
            assert audit.status_code == 200
            assert len(audit.json()) >= 2

            # STRICT USER ISOLATION: User B cannot see ANY of User A's resources
            assert client.get("/api/documents", headers=headers_b).json()["total"] == 0
            assert client.get(f"/api/documents/{doc_1['id']}", headers=headers_b).status_code == 404
            assert client.get(f"/api/documents/{doc_1['id']}/relationships", headers=headers_b).status_code == 404
            assert client.get("/api/search?q=Acme", headers=headers_b).json() == []
            assert client.get("/api/chat/conversations", headers=headers_b).json() == []
            assert client.get(f"/api/chat/conversations/{conv_id}", headers=headers_b).status_code == 404
            assert client.get("/api/comparisons", headers=headers_b).json() == []
            assert client.get(f"/api/comparisons/{comp['id']}", headers=headers_b).status_code == 404
            assert client.get("/api/workflows", headers=headers_b).json() == []
            assert client.get(f"/api/workflows/{wf_id}", headers=headers_b).status_code == 404
            assert client.get("/api/notifications", headers=headers_b).json() == []
            assert client.get("/api/insights", headers=headers_b).json()["total_documents"] == 0
            assert client.get("/api/audit", headers=headers_b).json() == []
    finally:
        _cleanup_users([uid_a, uid_b])
