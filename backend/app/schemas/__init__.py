# backend/app/schemas/__init__.py
from app.schemas.analytics import (
    AnalyticsSummary,
    DashboardAnalyticsResponse,
    OutcomeByTypeItem,
    ProcessingTrendItem,
    StatusDistributionItem,
    TypeDistributionItem,
)
from app.schemas.document import (
    DocumentCreate,
    DocumentListResponse,
    DocumentResponse,
    DocumentStatusLiteral,
    DocumentUpdate,
    DocumentUploadResponse,
)
from app.schemas.processing_log import ProcessingLogCreate, ProcessingLogResponse
from app.schemas.user_setting import UserSettingsModel
from app.schemas.watched_folder import (
    WatchedFolderCreate,
    WatchedFolderResponse,
    WatchedFolderUpdate,
)

__all__ = [
    "AnalyticsSummary",
    "DashboardAnalyticsResponse",
    "DocumentCreate",
    "DocumentListResponse",
    "DocumentResponse",
    "DocumentStatusLiteral",
    "DocumentUpdate",
    "DocumentUploadResponse",
    "OutcomeByTypeItem",
    "ProcessingLogCreate",
    "ProcessingLogResponse",
    "ProcessingTrendItem",
    "StatusDistributionItem",
    "TypeDistributionItem",
    "UserSettingsModel",
    "WatchedFolderCreate",
    "WatchedFolderResponse",
    "WatchedFolderUpdate",
]
