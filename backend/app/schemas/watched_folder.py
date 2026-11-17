"""
PARASITE Backend — Watched Folder Schemas
==========================================
Pydantic v2 schemas for monitored folders.
"""

import uuid
from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class WatchedFolderBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    folder_path: str = Field(..., min_length=1, max_length=500)
    is_active: bool = True
    process_automatically: bool = True
    move_processed: bool = True
    detect_duplicates: bool = True
    run_ocr: bool = True
    run_ai: bool = True
    require_review: bool = True


class WatchedFolderCreate(WatchedFolderBase):
    pass


class WatchedFolderUpdate(BaseModel):
    name: Optional[str] = None
    is_active: Optional[bool] = None
    process_automatically: Optional[bool] = None
    move_processed: Optional[bool] = None
    detect_duplicates: Optional[bool] = None
    run_ocr: Optional[bool] = None
    run_ai: Optional[bool] = None
    require_review: Optional[bool] = None


class WatchedFolderResponse(WatchedFolderBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: Optional[uuid.UUID] = None
    processed_count: int
    last_activity_at: Optional[datetime] = None
    status: str
    created_at: datetime
    updated_at: datetime
