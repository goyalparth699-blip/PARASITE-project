"""
PARASITE Backend — Workflows API Routes
========================================
Endpoints for managing automation workflows and inspecting execution logs.
"""

from datetime import datetime
from typing import Optional
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.auth_deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.models.workflow import WorkflowExecution
from app.services import workflow_service

router = APIRouter(prefix="/api/workflows")


class WorkflowCreate(BaseModel):
    name: str
    description: Optional[str] = None
    conditions: dict = {}
    actions: dict = {}
    is_active: bool = True


class WorkflowUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    conditions: Optional[dict] = None
    actions: Optional[dict] = None
    is_active: Optional[bool] = None


class WorkflowResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    name: str
    description: Optional[str] = None
    conditions: dict
    actions: dict
    is_active: bool
    created_at: datetime
    updated_at: datetime


class WorkflowExecutionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    workflow_id: uuid.UUID
    document_id: uuid.UUID
    result: str
    details: Optional[str] = None
    created_at: datetime


@router.get("", response_model=list[WorkflowResponse])
def list_workflows(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[WorkflowResponse]:
    """List all workflows belonging to the current user."""
    workflows = workflow_service.list_workflows(db, user_id=current_user.id)
    return [WorkflowResponse.model_validate(w) for w in workflows]


@router.post("", response_model=WorkflowResponse, status_code=status.HTTP_201_CREATED)
def create_workflow(
    payload: WorkflowCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> WorkflowResponse:
    """Create a new automation workflow for the current user."""
    workflow = workflow_service.create_workflow(
        db=db,
        user_id=current_user.id,
        name=payload.name,
        description=payload.description,
        conditions=payload.conditions,
        actions=payload.actions,
        is_active=payload.is_active,
    )
    return WorkflowResponse.model_validate(workflow)


@router.get("/{workflow_id}", response_model=WorkflowResponse)
def get_workflow(
    workflow_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> WorkflowResponse:
    """Retrieve a single workflow by ID."""
    workflow = workflow_service.get_workflow(
        db=db,
        user_id=current_user.id,
        workflow_id=workflow_id,
    )
    if workflow is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Workflow not found",
        )
    return WorkflowResponse.model_validate(workflow)


@router.put("/{workflow_id}", response_model=WorkflowResponse)
def update_workflow(
    workflow_id: uuid.UUID,
    payload: WorkflowUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> WorkflowResponse:
    """Update an existing workflow."""
    updates = payload.model_dump(exclude_unset=True)
    workflow = workflow_service.update_workflow(
        db=db,
        user_id=current_user.id,
        workflow_id=workflow_id,
        **updates,
    )
    if workflow is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Workflow not found",
        )
    return WorkflowResponse.model_validate(workflow)


@router.delete("/{workflow_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_workflow(
    workflow_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> None:
    """Delete a workflow belonging to the current user."""
    deleted = workflow_service.delete_workflow(
        db=db,
        user_id=current_user.id,
        workflow_id=workflow_id,
    )
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Workflow not found",
        )


@router.get("/{workflow_id}/executions", response_model=list[WorkflowExecutionResponse])
def list_workflow_executions(
    workflow_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[WorkflowExecutionResponse]:
    """List execution records for a user-owned workflow."""
    workflow = workflow_service.get_workflow(
        db=db,
        user_id=current_user.id,
        workflow_id=workflow_id,
    )
    if workflow is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Workflow not found",
        )

    stmt = (
        select(WorkflowExecution)
        .where(WorkflowExecution.workflow_id == workflow_id)
        .order_by(WorkflowExecution.created_at.desc())
    )
    executions = list(db.execute(stmt).scalars().all())
    return [WorkflowExecutionResponse.model_validate(e) for e in executions]
