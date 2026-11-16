"""
PARASITE Backend — Analytics Schemas
=====================================
Pydantic v2 schemas for the enhanced Dashboard Analytics view.
"""

from typing import Any, List
from pydantic import BaseModel
from app.schemas.document import DocumentResponse


class AnalyticsSummary(BaseModel):
    total: int
    processed: int
    processing: int
    failed: int
    duplicate: int
    review_required: int
    pending: int
    success_rate: float
    avg_confidence: float


class TypeDistributionItem(BaseModel):
    type: str
    count: int
    percentage: float
    color: str


class StatusDistributionItem(BaseModel):
    status: str
    label: str
    count: int
    color: str


class OutcomeByTypeItem(BaseModel):
    type: str
    processed: int
    review_required: int
    duplicate: int
    failed: int
    total: int


class ProcessingTrendItem(BaseModel):
    date: str
    label: str
    total: int
    processed: int
    failed: int
    duplicate: int


class DashboardAnalyticsResponse(BaseModel):
    time_range: str
    summary: AnalyticsSummary
    type_distribution: List[TypeDistributionItem]
    status_distribution: List[StatusDistributionItem]
    outcomes_by_type: List[OutcomeByTypeItem]
    processing_trend: List[ProcessingTrendItem]
    recent_documents: List[DocumentResponse]
