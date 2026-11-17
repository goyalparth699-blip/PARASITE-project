"""
PARASITE Backend — Watched Folder Schemas
==========================================
Pydantic v2 schemas for monitored folders.
"""

import os
import uuid
from datetime import datetime
from pathlib import Path
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


def sanitize_folder_path_string(val: str) -> str:
    """Strip outer quotes, unescape spaces, and strip trailing whitespace/slashes."""
    if not val:
        return val
    cleaned = val.strip()
    # Iteratively strip enclosing quotes and trim inside
    while (cleaned.startswith("'") and cleaned.endswith("'")) or (
        cleaned.startswith('"') and cleaned.endswith('"')
    ):
        cleaned = cleaned[1:-1].strip()
    cleaned = cleaned.strip("'\"").strip()
    cleaned = cleaned.replace(r"\ ", " ")
    return cleaned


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

    @field_validator("folder_path", mode="before")
    @classmethod
    def clean_folder_path(cls, v: str) -> str:
        if isinstance(v, str):
            return sanitize_folder_path_string(v)
        return v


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
