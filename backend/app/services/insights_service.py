"""
PARASITE Backend — Insights Service Layer
==========================================
Generates user-scoped document intelligence insights directly from PostgreSQL,
including type breakdowns, confidence statistics, duplicate rates, AI vs. rule
classification ratios, 4-week processing trends, top vendors, and actionable
recommendations.
"""

import uuid
from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.document import Document


def _ensure_utc(dt: datetime) -> datetime:
    """Normalize naive or aware datetimes to UTC."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def generate_insights(db: Session, user_id: uuid.UUID | None = None) -> dict[str, Any]:
    """Query a user's documents and compute aggregate insights and recommendations."""
    base_filters = []
    if user_id is not None:
        resolved_user_id = uuid.UUID(user_id) if isinstance(user_id, str) else user_id
        base_filters.append(Document.user_id == resolved_user_id)

    # 1. Total documents & confidence statistics via SQL aggregates
    stats_stmt = select(
        func.count(Document.id),
        func.avg(Document.confidence_score),
        func.min(Document.confidence_score),
        func.max(Document.confidence_score),
        func.count(Document.confidence_score),
    ).where(*base_filters)
    total_documents, avg_conf, min_conf, max_conf, scored_count = db.execute(stats_stmt).one()
    total_documents = int(total_documents or 0)
    scored_count = int(scored_count or 0)

    confidence_stats = {
        "avg": round(float(avg_conf), 4) if avg_conf is not None else 0.0,
        "min": round(float(min_conf), 4) if min_conf is not None else 0.0,
        "max": round(float(max_conf), 4) if max_conf is not None else 0.0,
    }

    # 2. Breakdown by document_type via SQL GROUP BY
    type_stmt = (
        select(Document.document_type, func.count(Document.id))
        .where(*base_filters)
        .group_by(Document.document_type)
    )
    type_breakdown: dict[str, int] = {}
    for doc_type, count in db.execute(type_stmt).all():
        key = doc_type or "Other"
        type_breakdown[key] = type_breakdown.get(key, 0) + int(count)

    # 3. Fetch document rows for status rates, JSON metadata analysis, and weekly trends
    docs_stmt = select(
        Document.status,
        Document.extracted_metadata,
        Document.created_at,
    ).where(*base_filters)
    rows = db.execute(docs_stmt).all()

    duplicate_count = 0
    failed_count = 0
    review_required_count = 0
    ai_count = 0
    rule_count = 0
    unknown_source_count = 0
    vendor_counts: Counter[str] = Counter()

    now = datetime.now(timezone.utc)
    # 4 contiguous 7-day buckets ending at `now` (oldest -> newest)
    week_buckets: list[dict[str, Any]] = []
    for idx in range(3, -1, -1):
        week_end = now - timedelta(days=idx * 7)
        week_start = week_end - timedelta(days=7)
        week_buckets.append(
            {
                "week": f"Week {4 - idx}",
                "start_date": week_start.date().isoformat(),
                "end_date": week_end.date().isoformat(),
                "count": 0,
                "_start": week_start,
                "_end": week_end,
            }
        )

    for status, metadata, created_at in rows:
        if status == "duplicate":
            duplicate_count += 1
        elif status == "failed":
            failed_count += 1
        elif status == "review_required":
            review_required_count += 1

        if isinstance(metadata, dict):
            source = metadata.get("classification_source")
            if isinstance(source, str):
                normalized_source = source.strip().lower()
                if normalized_source in ("ollama", "ai", "llm") or normalized_source.startswith("ai"):
                    ai_count += 1
                elif "rule" in normalized_source or normalized_source == "fallback":
                    rule_count += 1
                else:
                    unknown_source_count += 1
            else:
                unknown_source_count += 1

            fields = metadata.get("fields")
            if isinstance(fields, dict):
                vendor = fields.get("vendor_name")
                if isinstance(vendor, str) and vendor.strip():
                    vendor_counts[vendor.strip()] += 1
        else:
            unknown_source_count += 1

        if created_at is not None:
            created_utc = _ensure_utc(created_at)
            for i, bucket in enumerate(week_buckets):
                is_last = i == len(week_buckets) - 1
                if is_last:
                    if bucket["_start"] <= created_utc <= bucket["_end"]:
                        bucket["count"] += 1
                        break
                elif bucket["_start"] <= created_utc < bucket["_end"]:
                    bucket["count"] += 1
                    break

    duplicate_rate = (
        round((duplicate_count / total_documents) * 100, 2)
        if total_documents > 0
        else 0.0
    )

    classified_total = ai_count + rule_count
    ai_vs_rule_ratio = {
        "ai": ai_count,
        "rule_based": rule_count,
        "unknown": unknown_source_count,
        "ai_percentage": round((ai_count / classified_total) * 100, 2) if classified_total > 0 else 0.0,
        "rule_percentage": round((rule_count / classified_total) * 100, 2) if classified_total > 0 else 0.0,
        "ratio": round(ai_count / rule_count, 2) if rule_count > 0 else (float(ai_count) if ai_count > 0 else 0.0),
    }

    processing_trends = [
        {
            "week": b["week"],
            "start_date": b["start_date"],
            "end_date": b["end_date"],
            "count": b["count"],
        }
        for b in week_buckets
    ]

    top_vendors = [
        {"vendor_name": name, "count": count}
        for name, count in sorted(vendor_counts.items(), key=lambda item: (-item[1], item[0].lower()))[:10]
    ]

    # 4. Pattern-based recommendations
    recommendations: list[str] = []
    if total_documents == 0:
        recommendations.append(
            "Upload your first documents to start generating insights and automated organization."
        )
    else:
        if scored_count > 0 and confidence_stats["avg"] < 0.6:
            recommendations.append("Consider reviewing low-confidence documents")

        if review_required_count > 0:
            recommendations.append(
                f"{review_required_count} document(s) require manual review due to validation or confidence thresholds."
            )

        if failed_count > 0:
            recommendations.append(
                f"{failed_count} document(s) failed processing; inspect error details and re-run or re-upload."
            )

        if total_documents >= 3 and duplicate_rate > 15.0:
            recommendations.append(
                f"Duplicate rate is {duplicate_rate}%; consider deduplicating files before ingestion."
            )

        if classified_total > 0 and rule_count > ai_count:
            recommendations.append(
                "Most documents fell back to rule-based classification; ensure the AI model service is running for richer extraction."
            )

        other_count = type_breakdown.get("Other", 0)
        if total_documents >= 3 and (other_count / total_documents) > 0.3:
            recommendations.append(
                "A high share of documents are classified as 'Other'; consider expanding category rules or reviewing document quality."
            )

        if not recommendations:
            recommendations.append(
                "Document processing is healthy with strong confidence scores and low error rates."
            )

    return {
        "total_documents": total_documents,
        "type_breakdown": type_breakdown,
        "confidence_stats": confidence_stats,
        "duplicate_rate": duplicate_rate,
        "ai_vs_rule_ratio": ai_vs_rule_ratio,
        "processing_trends": processing_trends,
        "top_vendors": top_vendors,
        "recommendations": recommendations,
    }
