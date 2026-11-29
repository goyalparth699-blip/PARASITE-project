/**
 * PARASITE — Analytics Dashboard Page (/)
 * =========================================
 * Comprehensive document processing analytics:
 * - Dynamic Time Period filtering (Today, Last 7 days, Last 30 days, All time)
 * - 8 Core metric cards (Total, Processed, Review Needed, Duplicates, Pending, Failed, Success Rate, Avg Confidence)
 * - 4 Interactive Recharts visualizations (Donut, Bar, Horizontal Stacked Bar, Area Trend)
 * - Status distribution breakdown
 * - Actionable empty state when no documents exist
 * - Recent documents activity feed
 */

"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Copy,
  AlertTriangle,
  Upload,
  TrendingUp,
  Brain,
  FolderSync,
  PieChart as PieChartIcon,
  BarChart3,
  Calendar,
  Sparkles,
  Lightbulb,
  Building2,
} from "lucide-react";

import { getAnalytics, getAIInsights } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { TopBar } from "@/components/layout/TopBar";
import { StatsCard } from "@/components/documents/StatsCard";
import { RecentDocuments } from "@/components/documents/RecentDocuments";
import { UploadModal } from "@/components/documents/UploadModal";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import { EmptyState } from "@/components/ui/EmptyState";
import { TypeDistributionChart } from "@/components/dashboard/TypeDistributionChart";
import { VolumeComparisonChart } from "@/components/dashboard/VolumeComparisonChart";
import { ProcessingHealthChart } from "@/components/dashboard/ProcessingHealthChart";
import { ProcessingTrendChart } from "@/components/dashboard/ProcessingTrendChart";
import { StatusBreakdownBar } from "@/components/dashboard/StatusBreakdownBar";
import type { AIInsights, DashboardAnalyticsResponse } from "@/types";

type TimeRangeOption = "today" | "7d" | "30d" | "all";

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardAnalyticsResponse | null>(null);
  const [insights, setInsights] = useState<AIInsights | null>(null);
  const [timeRange, setTimeRange] = useState<TimeRangeOption>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  const fetchData = useCallback(async (range: TimeRangeOption) => {
    setLoading(true);
    setError(null);
    try {
      const [result, insightsResult] = await Promise.all([
        getAnalytics(range),
        getAIInsights().catch(() => null),
      ]);
      setData(result);
      setInsights(insightsResult);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load dashboard analytics."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData(timeRange);
  }, [fetchData, timeRange, user?.id]);

  const handleTimeRangeChange = (range: TimeRangeOption) => {
    setTimeRange(range);
  };

  const summary = data?.summary;
  const hasDocuments = (summary?.total ?? 0) > 0;

  return (
    <div className="flex flex-col">
      <TopBar
        title="Dashboard"
        subtitle="What's happening with my documents?"
      />

      <div className="flex-1 p-6 space-y-6">
        {/* ── Personalized Greeting Banner ───────────────────────────────── */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between rounded-xl border border-white/[0.08] bg-gradient-to-r from-indigo-950/40 via-[#0d0d14] to-[#0a0a0c] p-5 shadow-sm">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Welcome back, {user?.display_name || "User"} 👋
            </h2>
            <p className="mt-1 text-xs text-white/50">
              Here is what PARASITE has automated, classified, and organized across your workspace.
            </p>
          </div>
          <div className="mt-3 sm:mt-0 flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
              Logged in as {user?.email || ""}
            </span>
          </div>
        </div>

        {/* ── Control Header: Time Period Selector & Actions ────────────── */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          {/* Time range pills */}
          <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] p-1">
            <Calendar className="ml-2 mr-1 h-3.5 w-3.5 text-white/40" />
            {(
              [
                { label: "Today", value: "today" },
                { label: "Last 7 Days", value: "7d" },
                { label: "Last 30 Days", value: "30d" },
                { label: "All Time", value: "all" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                onClick={() => handleTimeRangeChange(opt.value)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
                  timeRange === opt.value
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-white/60 hover:text-white hover:bg-white/[0.05]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => fetchData(timeRange)}
              className="flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs font-medium text-white/70 hover:bg-white/[0.06] hover:text-white transition-colors"
              title="Refresh Analytics"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>

            <button
              type="button"
              onClick={() => setIsUploadOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 transition-colors"
            >
              <Upload className="h-4 w-4" />
              Upload Document
            </button>
          </div>
        </div>

        {/* ── Loading ─────────────────────────────────────────────────── */}
        {loading && (
          <div className="flex justify-center py-20">
            <LoadingSpinner label="Aggregating pipeline metrics…" />
          </div>
        )}

        {/* ── Error ───────────────────────────────────────────────────── */}
        {!loading && error && (
          <ErrorAlert
            message="Could not load analytics"
            detail={error}
            onRetry={() => fetchData(timeRange)}
          />
        )}

        {/* ── Empty State ─────────────────────────────────────────────── */}
        {!loading && !error && !hasDocuments && (
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-8">
            <EmptyState
              title="No documents yet"
              description="Your document analytics will appear here once PARASITE processes some documents. Add a document or monitor a folder to get started."
              action={
                <div className="flex items-center justify-center gap-3">
                  <button
                    onClick={() => setIsUploadOpen(true)}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 transition-colors"
                  >
                    <Upload className="h-4 w-4" />
                    Add Document
                  </button>
                  <Link
                    href="/processing"
                    className="inline-flex items-center gap-2 rounded-lg border border-white/[0.1] bg-white/[0.04] px-4 py-2 text-xs font-medium text-white/80 hover:bg-white/[0.08] transition-colors"
                  >
                    <FolderSync className="h-4 w-4 text-indigo-400" />
                    Manage Folders
                  </Link>
                </div>
              }
            />
          </div>
        )}

        {/* ── Analytics Content ───────────────────────────────────────── */}
        {!loading && !error && hasDocuments && data && summary && (
          <>
            {/* ── Section 1: Core Metrics Grid ── */}
            <section aria-label="Pipeline metrics summary">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-8">
                <StatsCard
                  label="Total Documents"
                  value={summary.total}
                  icon={<FileText className="h-4 w-4" />}
                  colorClass="text-indigo-400"
                  description="In repository"
                />
                <StatsCard
                  label="Processed"
                  value={summary.processed}
                  icon={<CheckCircle2 className="h-4 w-4" />}
                  colorClass="text-emerald-400"
                  description="Successfully extracted"
                />
                <StatsCard
                  label="Review Needed"
                  value={summary.review_required}
                  icon={<AlertTriangle className="h-4 w-4" />}
                  colorClass="text-amber-400"
                  description="Flagged for manual check"
                />
                <StatsCard
                  label="Duplicates"
                  value={summary.duplicate}
                  icon={<Copy className="h-4 w-4" />}
                  colorClass="text-purple-400"
                  description="SHA-256 deduplicated"
                />
                <StatsCard
                  label="Pending"
                  value={summary.pending}
                  icon={<Clock className="h-4 w-4" />}
                  colorClass="text-yellow-400"
                  description="Awaiting processing"
                />
                <StatsCard
                  label="Failed"
                  value={summary.failed}
                  icon={<XCircle className="h-4 w-4" />}
                  colorClass="text-red-400"
                  description="Pipeline errors"
                />
                <StatsCard
                  label="Success Rate"
                  value={`${summary.success_rate}%`}
                  icon={<TrendingUp className="h-4 w-4" />}
                  colorClass="text-teal-400"
                  description="Completed ratio"
                />
                <StatsCard
                  label="AI Confidence"
                  value={`${summary.avg_confidence}%`}
                  icon={<Brain className="h-4 w-4" />}
                  colorClass="text-cyan-400"
                  description="Average model score"
                />
              </div>
            </section>

            {/* ── Section 2: Status Breakdown Segmented Bar ── */}
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-semibold text-white/80 uppercase tracking-wider">
                  Pipeline Status Distribution
                </h3>
                <span className="text-xs text-white/40">
                  {summary.total} total files evaluated
                </span>
              </div>
              <StatusBreakdownBar
                data={data.status_distribution}
                total={summary.total}
              />
            </div>

            {/* ── Section 3: Document Type Analytics (2x2 Visualizations) ── */}
            <section aria-label="Visual document analytics" className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-white">
                    Document Type & Performance Analytics
                  </h2>
                  <p className="text-xs text-white/40">
                    Multidimensional breakdown of classifications, volume, outcomes, and timelines
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* Visual 1: Donut Distribution */}
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between border-b border-white/[0.06] pb-3 mb-2">
                    <div className="flex items-center gap-2">
                      <PieChartIcon className="h-4 w-4 text-indigo-400" />
                      <h3 className="text-sm font-medium text-white">
                        Document Distribution by Type
                      </h3>
                    </div>
                    <span className="text-[11px] text-white/30">Donut breakdown</span>
                  </div>
                  <TypeDistributionChart
                    data={data.type_distribution}
                    total={summary.total}
                  />
                </div>

                {/* Visual 2: Category Volume Bar Chart */}
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between border-b border-white/[0.06] pb-3 mb-2">
                    <div className="flex items-center gap-2">
                      <BarChart3 className="h-4 w-4 text-indigo-400" />
                      <h3 className="text-sm font-medium text-white">
                        Document Count by Category
                      </h3>
                    </div>
                    <span className="text-[11px] text-white/30">Category comparison</span>
                  </div>
                  <VolumeComparisonChart data={data.type_distribution} />
                </div>

                {/* Visual 3: Horizontal Stacked Bar - Outcomes by Type */}
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between border-b border-white/[0.06] pb-3 mb-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      <h3 className="text-sm font-medium text-white">
                        Processing Outcomes by Category
                      </h3>
                    </div>
                    <span className="text-[11px] text-white/30">
                      Processed vs Review vs Dupes
                    </span>
                  </div>
                  <ProcessingHealthChart data={data.outcomes_by_type} />
                </div>

                {/* Visual 4: Ingestion & Completion Timeline Trend */}
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between border-b border-white/[0.06] pb-3 mb-2">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="h-4 w-4 text-teal-400" />
                      <h3 className="text-sm font-medium text-white">
                        Processing Activity Over Time
                      </h3>
                    </div>
                    <span className="text-[11px] text-white/30">
                      Daily volume trend
                    </span>
                  </div>
                  <ProcessingTrendChart data={data.processing_trend} />
                </div>
              </div>
            </section>

            {/* ── Section 4: AI Intelligence Insights ── */}
            {insights && (
              <section aria-label="AI Intelligence Insights" className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {/* Recommendations Card */}
                <div className="lg:col-span-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 space-y-3">
                  <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-indigo-400" />
                      <h3 className="text-sm font-semibold text-white">
                        AI Pipeline Insights &amp; Recommendations
                      </h3>
                    </div>
                    <span className="text-[11px] text-white/40">
                      AI vs Rule: {insights.ai_vs_rule_ratio?.ai_percentage ?? 0}% AI · Duplicate rate: {insights.duplicate_rate}%
                    </span>
                  </div>
                  <ul className="space-y-2">
                    {insights.recommendations.map((rec, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 rounded-lg border border-white/[0.05] bg-white/[0.02] px-3 py-2 text-xs text-white/80"
                      >
                        <Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-400 mt-0.5" />
                        <span>{rec}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Top Vendors & Confidence Card */}
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 space-y-3">
                  <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
                    <div className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-cyan-400" />
                      <h3 className="text-sm font-semibold text-white">
                        Top Entities &amp; Confidence
                      </h3>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2">
                      <p className="text-[10px] text-white/40">Avg</p>
                      <p className="text-sm font-semibold text-white">
                        {Math.round((insights.confidence_stats?.avg ?? 0) * 100)}%
                      </p>
                    </div>
                    <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2">
                      <p className="text-[10px] text-white/40">Min</p>
                      <p className="text-sm font-semibold text-amber-300">
                        {Math.round((insights.confidence_stats?.min ?? 0) * 100)}%
                      </p>
                    </div>
                    <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2">
                      <p className="text-[10px] text-white/40">Max</p>
                      <p className="text-sm font-semibold text-emerald-300">
                        {Math.round((insights.confidence_stats?.max ?? 0) * 100)}%
                      </p>
                    </div>
                  </div>
                  {insights.top_vendors && insights.top_vendors.length > 0 ? (
                    <div className="space-y-1.5 pt-1">
                      <p className="text-[11px] font-medium text-white/40 uppercase tracking-wider">
                        Top Vendors
                      </p>
                      {insights.top_vendors.slice(0, 4).map((v) => (
                        <div
                          key={v.vendor_name}
                          className="flex items-center justify-between text-xs text-white/70"
                        >
                          <span className="truncate pr-2">{v.vendor_name}</span>
                          <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-medium text-indigo-300">
                            {v.count}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-white/40">
                      Upload invoices to track vendor concentrations.
                    </p>
                  )}
                </div>
              </section>
            )}

            {/* ── Section 5: Recent Documents Activity ── */}
            <section
              className="rounded-xl border border-white/[0.08] bg-white/[0.02]"
              aria-label="Recent documents"
            >
              <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Recent Documents Activity
                  </h2>
                  <p className="text-xs text-white/30">
                    Latest records ingested and classified by the pipeline
                  </p>
                </div>
                <Link
                  href="/documents"
                  className="rounded-md px-3 py-1.5 text-xs text-indigo-400 hover:text-indigo-300 hover:bg-indigo-600/10 transition-colors"
                >
                  View all documents &rarr;
                </Link>
              </div>
              <div className="px-5 py-2">
                <RecentDocuments documents={data.recent_documents.slice(0, 6)} />
              </div>
            </section>

            {/* Active Pipeline Architecture Banner */}
            <div className="rounded-lg border border-white/[0.06] bg-indigo-600/5 p-4 flex items-center justify-between text-xs text-white/50">
              <p>
                <span className="font-semibold text-indigo-400">
                  PARASITE Active Architecture:
                </span>{" "}
                80% deterministic automation (hashing, deduplication, schema validation, multi-folder monitoring) · 20% local AI (Tesseract OCR, Ollama LLM classification).
              </p>
              <span className="text-white/30">All data from PostgreSQL</span>
            </div>
          </>
        )}

        <UploadModal
          isOpen={isUploadOpen}
          onClose={() => setIsUploadOpen(false)}
          onUploaded={() => {
            fetchData(timeRange);
          }}
        />
      </div>
    </div>
  );
}
