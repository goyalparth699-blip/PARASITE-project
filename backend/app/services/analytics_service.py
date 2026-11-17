"""
PARASITE Backend — Analytics Service Layer
===========================================
Calculates live aggregation metrics, distributions, and trend data directly
from PostgreSQL for the Dashboard visualization suite.
Supports time_range filtering ('today', '7d', '30d', 'all').
"""

import uuid
from datetime import datetime, timedelta, timezone
from typing import Sequence

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models.document import Document
from app.schemas.analytics import (
    AnalyticsSummary,
    DashboardAnalyticsResponse,
    OutcomeByTypeItem,
    ProcessingTrendItem,
    StatusDistributionItem,
    TypeDistributionItem,
)
from app.schemas.document import DocumentResponse

TYPE_COLORS = {
    "Invoices": "#6366f1",      # Indigo
    "Certificates": "#06b6d4",  # Cyan
    "Reports": "#10b981",       # Emerald
    "Applications": "#f59e0b",  # Amber
    "Identity": "#8b5cf6",      # Violet
    "Other": "#64748b",         # Slate
}

STATUS_COLORS = {
    "processed": "#10b981",
    "review_required": "#f59e0b",
    "duplicate": "#a855f7",
    "processing": "#3b82f6",
    "pending": "#eab308",
    "failed": "#ef4444",
}


def get_dashboard_analytics(
    db: Session,
    time_range: str = "all",
    user_id: uuid.UUID | None = None,
) -> DashboardAnalyticsResponse:
    """Calculate comprehensive dashboard analytics for the specified time range and user."""
    now = datetime.now(timezone.utc)
    since_date: datetime | None = None

    if time_range == "today":
        since_date = now.replace(hour=0, minute=0, second=0, microsecond=0)
    elif time_range == "7d":
        since_date = now - timedelta(days=7)
    elif time_range == "30d":
        since_date = now - timedelta(days=30)
    else:
        time_range = "all"

    # Base query for the time range
    query = select(Document)
    if user_id is not None:
        query = query.where(Document.user_id == user_id)
    if since_date is not None:
        query = query.where(Document.created_at >= since_date)

    docs: Sequence[Document] = db.execute(query.order_by(Document.created_at.desc())).scalars().all()
    total = len(docs)

    # 1. Summary Counts
    processed = sum(1 for d in docs if d.status == "processed")
    processing = sum(1 for d in docs if d.status == "processing")
    failed = sum(1 for d in docs if d.status == "failed")
    duplicate = sum(1 for d in docs if d.status == "duplicate")
    review_required = sum(1 for d in docs if d.status == "review_required")
    pending = sum(1 for d in docs if d.status == "pending")

    net_unique = total - duplicate
    success_rate = (processed / net_unique * 100) if net_unique > 0 else 0.0

    scores = [d.confidence_score for d in docs if d.confidence_score is not None and d.status == "processed"]
    avg_conf = (sum(scores) / len(scores)) if scores else 0.0

    summary = AnalyticsSummary(
        total=total,
        processed=processed,
        processing=processing,
        failed=failed,
        duplicate=duplicate,
        review_required=review_required,
        pending=pending,
        success_rate=round(success_rate, 1),
        avg_confidence=round(avg_conf, 2),
    )

    # 2. Type Distribution (for Pie/Donut & Bar chart)
    type_counts: dict[str, int] = {}
    for d in docs:
        t = d.document_type or "Other"
        type_counts[t] = type_counts.get(t, 0) + 1

    type_distribution: list[TypeDistributionItem] = []
    for t_name, count in sorted(type_counts.items(), key=lambda x: x[1], reverse=True):
        pct = (count / total * 100) if total > 0 else 0.0
        type_distribution.append(
            TypeDistributionItem(
                type=t_name,
                count=count,
                percentage=round(pct, 1),
                color=TYPE_COLORS.get(t_name, "#64748b"),
            )
        )

    # 3. Status Distribution
    status_counts = {
        "processed": processed,
        "review_required": review_required,
        "duplicate": duplicate,
        "processing": processing,
        "pending": pending,
        "failed": failed,
    }
    status_labels = {
        "processed": "Processed",
        "review_required": "Review Needed",
        "duplicate": "Duplicates",
        "processing": "Processing",
        "pending": "Pending",
        "failed": "Failed",
    }
    status_distribution: list[StatusDistributionItem] = [
        StatusDistributionItem(
            status=st,
            label=status_labels[st],
            count=cnt,
            color=STATUS_COLORS.get(st, "#64748b"),
        )
        for st, cnt in status_counts.items()
        if cnt > 0
    ]

    # 4. Outcomes By Type (for Horizontal Stacked Bar)
    outcomes_map: dict[str, dict[str, int]] = {}
    for d in docs:
        t = d.document_type or "Other"
        if t not in outcomes_map:
            outcomes_map[t] = {"processed": 0, "review_required": 0, "duplicate": 0, "failed": 0, "total": 0}
        outcomes_map[t]["total"] += 1
        if d.status in outcomes_map[t]:
            outcomes_map[t][d.status] += 1

    outcomes_by_type: list[OutcomeByTypeItem] = [
        OutcomeByTypeItem(
            type=t,
            processed=vals["processed"],
            review_required=vals["review_required"],
            duplicate=vals["duplicate"],
            failed=vals["failed"],
            total=vals["total"],
        )
        for t, vals in sorted(outcomes_map.items(), key=lambda x: x[1]["total"], reverse=True)
    ]

    # 5. Processing Trend (Daily activity bucketed over last 7 to 14 days)
    trend_buckets: dict[str, dict[str, int]] = {}
    num_days = 7 if time_range in ("today", "7d") else 14 if time_range == "30d" else 10

    for i in range(num_days - 1, -1, -1):
        day_date = now - timedelta(days=i)
        key = day_date.strftime("%Y-%m-%d")
        label = day_date.strftime("%b %d")
        trend_buckets[key] = {"total": 0, "processed": 0, "failed": 0, "duplicate": 0, "label": label}

    for d in docs:
        d_key = d.created_at.astimezone(timezone.utc).strftime("%Y-%m-%d")
        if d_key in trend_buckets:
            trend_buckets[d_key]["total"] += 1
            if d.status == "processed":
                trend_buckets[d_key]["processed"] += 1
            elif d.status == "failed":
                trend_buckets[d_key]["failed"] += 1
            elif d.status == "duplicate":
                trend_buckets[d_key]["duplicate"] += 1

    processing_trend: list[ProcessingTrendItem] = [
        ProcessingTrendItem(
            date=k,
            label=v["label"],
            total=v["total"],
            processed=v["processed"],
            failed=v["failed"],
            duplicate=v["duplicate"],
        )
        for k, v in sorted(trend_buckets.items())
    ]

    # 6. Recent Documents (Top 5)
    recent_query = (
        select(Document)
        .options(selectinload(Document.logs))
    )
    if user_id is not None:
        recent_query = recent_query.where(Document.user_id == user_id)
    recent_query = recent_query.order_by(Document.created_at.desc()).limit(5)
    recent_docs = list(db.execute(recent_query).scalars().all())

    return DashboardAnalyticsResponse(
        time_range=time_range,
        summary=summary,
        type_distribution=type_distribution,
        status_distribution=status_distribution,
        outcomes_by_type=outcomes_by_type,
        processing_trend=processing_trend,
        recent_documents=[DocumentResponse.model_validate(d) for d in recent_docs],
    )
