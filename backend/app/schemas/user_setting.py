"""
PARASITE Backend — User Setting Schemas
========================================
Pydantic v2 schemas for user preferences.
"""

from typing import Any, Optional
from pydantic import BaseModel, Field


class UserSettingsModel(BaseModel):
    user_display_name: str = "Student Researcher"
    default_view: str = "table"  # "table" | "cards"
    date_format: str = "locale"
    default_sort_field: str = "created_at"
    default_sort_order: str = "desc"
    default_status_filter: str = ""
    default_type_filter: str = ""
    auto_process: bool = True
    detect_duplicates: bool = True
    enable_ocr: bool = True
    enable_ai: bool = True
    confidence_threshold: float = Field(0.60, ge=0.0, le=1.0)
    notification_on_success: bool = True
    notification_on_failure: bool = True
    notification_on_duplicate: bool = True
    notification_on_review: bool = True
    default_incoming_folder: str = "storage/incoming"
    default_organized_folder: str = "storage/organized"
    theme: str = "dark"
