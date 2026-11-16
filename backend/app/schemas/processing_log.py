"""
PARASITE Backend — Processing Log Schemas
==========================================
Pydantic v2 schemas for document processing log history.
"""

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class ProcessingLogCreate(BaseModel):
    """Schema for creating a log entry internally."""

    stage: str = Field(..., max_length=64, description="Pipeline stage.")
    status: str = Field(default="info", max_length=32, description="Log status outcome (info, success, warning, error).")
    message: str = Field(..., description="Log message.")


class ProcessingLogResponse(BaseModel):
    """Schema for returning a log entry over the API."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID = Field(description="Unique log ID.")
    document_id: uuid.UUID = Field(description="Parent document UUID.")
    stage: str = Field(description="Pipeline stage.")
    status: str = Field(description="Status outcome.")
    message: str = Field(description="Log message.")
    created_at: datetime = Field(description="Timestamp of log event.")
