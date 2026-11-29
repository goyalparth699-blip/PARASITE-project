"""
PARASITE Backend — Workflow Service Layer
==========================================
Handles CRUD operations for user-defined automation workflows and evaluates
active workflow rules against processed documents.
"""

from typing import Any
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.document import Document, DocumentStatus
from app.models.workflow import Workflow, WorkflowExecution


_UPDATABLE_FIELDS = frozenset({"name", "description", "conditions", "actions", "is_active"})


def create_workflow(
    db: Session,
    user_id: uuid.UUID,
    name: str,
    description: str | None,
    conditions: dict[str, Any],
    actions: dict[str, Any],
    is_active: bool = True,
) -> Workflow:
    """Create and persist a new automation workflow for a user."""
    workflow = Workflow(
        user_id=user_id,
        name=name,
        description=description,
        conditions=conditions or {},
        actions=actions or {},
        is_active=is_active,
    )
    db.add(workflow)
    db.commit()
    db.refresh(workflow)
    return workflow


def list_workflows(
    db: Session,
    user_id: uuid.UUID,
) -> list[Workflow]:
    """Return all workflows belonging to the given user, newest first."""
    stmt = (
        select(Workflow)
        .where(Workflow.user_id == user_id)
        .order_by(Workflow.created_at.desc())
    )
    return list(db.execute(stmt).scalars().all())


def get_workflow(
    db: Session,
    user_id: uuid.UUID,
    workflow_id: uuid.UUID,
) -> Workflow | None:
    """Retrieve a single workflow by ID scoped to the owning user."""
    stmt = select(Workflow).where(
        Workflow.id == workflow_id,
        Workflow.user_id == user_id,
    )
    return db.execute(stmt).scalars().first()


def update_workflow(
    db: Session,
    user_id: uuid.UUID,
    workflow_id: uuid.UUID,
    **kwargs: Any,
) -> Workflow | None:
    """Update allowed fields on an existing user-owned workflow."""
    workflow = get_workflow(db, user_id, workflow_id)
    if workflow is None:
        return None

    for field, value in kwargs.items():
        if field not in _UPDATABLE_FIELDS:
            continue
        if value is None and field != "description":
            continue
        setattr(workflow, field, value)

    db.commit()
    db.refresh(workflow)
    return workflow


def delete_workflow(
    db: Session,
    user_id: uuid.UUID,
    workflow_id: uuid.UUID,
) -> bool:
    """Delete a user-owned workflow. Returns True if deleted, False if not found."""
    workflow = get_workflow(db, user_id, workflow_id)
    if workflow is None:
        return False

    db.delete(workflow)
    db.commit()
    return True


def _matches_conditions(document: Document, conditions: dict[str, Any] | None) -> bool:
    """Check whether a document satisfies all specified workflow conditions."""
    if not conditions:
        return True

    expected_doc_type = conditions.get("document_type")
    if expected_doc_type:
        actual_doc_type = (document.document_type or "").strip().lower()
        if actual_doc_type != str(expected_doc_type).strip().lower():
            return False

    min_confidence = conditions.get("min_confidence")
    if min_confidence is not None:
        if document.confidence_score is None or document.confidence_score < float(min_confidence):
            return False

    expected_status = conditions.get("status")
    if expected_status:
        actual_status = (document.status or "").strip().lower()
        if actual_status != str(expected_status).strip().lower():
            return False

    expected_mime = conditions.get("mime_type")
    if expected_mime:
        actual_mime = (document.mime_type or "").strip().lower()
        target_mime = str(expected_mime).strip().lower()
        if target_mime.endswith("/*"):
            if not actual_mime.startswith(target_mime[:-1]):
                return False
        elif actual_mime != target_mime:
            return False

    return True


def _execute_actions(document: Document, actions: dict[str, Any] | None) -> list[str]:
    """Apply configured workflow actions to a document and return action summaries."""
    if not actions:
        return []

    applied: list[str] = []

    if actions.get("auto_approve"):
        document.status = DocumentStatus.PROCESSED
        applied.append(f"status={DocumentStatus.PROCESSED}")

    # require_review takes precedence if both review and auto-approve flags are set
    if actions.get("require_review"):
        document.status = DocumentStatus.REVIEW_REQUIRED
        applied.append(f"status={DocumentStatus.REVIEW_REQUIRED}")

    tag_value = actions.get("tag")
    if tag_value:
        metadata = dict(document.extracted_metadata or {})
        existing_tags = list(metadata.get("tags") or [])
        new_tags = tag_value if isinstance(tag_value, list) else [str(tag_value)]
        added_tags: list[str] = []
        for tag in new_tags:
            normalized = str(tag).strip()
            if normalized and normalized not in existing_tags:
                existing_tags.append(normalized)
                added_tags.append(normalized)
        metadata["tags"] = existing_tags
        document.extracted_metadata = metadata
        if added_tags:
            applied.append(f"tags+={added_tags}")

    return applied


def evaluate_workflows(
    db: Session,
    user_id: uuid.UUID,
    document: Document,
) -> list[WorkflowExecution]:
    """Evaluate all active workflows for a user against a document.

    For each matching workflow, executes its configured actions on the document
    and persists a WorkflowExecution audit record.
    """
    stmt = (
        select(Workflow)
        .where(
            Workflow.user_id == user_id,
            Workflow.is_active.is_(True),
        )
        .order_by(Workflow.created_at.asc())
    )
    active_workflows = list(db.execute(stmt).scalars().all())

    executions: list[WorkflowExecution] = []
    for workflow in active_workflows:
        if not _matches_conditions(document, workflow.conditions):
            continue

        try:
            applied = _execute_actions(document, workflow.actions)
            details = "; ".join(applied) if applied else "matched (no-op)"
            execution = WorkflowExecution(
                workflow_id=workflow.id,
                document_id=document.id,
                result="executed",
                details=details,
            )
        except Exception as exc:
            execution = WorkflowExecution(
                workflow_id=workflow.id,
                document_id=document.id,
                result="error",
                details=str(exc),
            )

        db.add(execution)
        executions.append(execution)

    if executions:
        db.commit()
        for execution in executions:
            db.refresh(execution)

    return executions
