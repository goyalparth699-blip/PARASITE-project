/**
 * PARASITE — Dashboard Page (/)
 * ================================
 * Fetches live document data from the backend and renders:
 * - Status breakdown summary cards
 * - Recent documents list
 * - Clear error + empty states
 *
 * This is a Client Component so it can show loading states and retry.
 */

"use client";

import { useEffect, useState, useCallback } from "react";
import {
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw,
} from "lucide-react";

import { listDocuments } from "@/lib/api";
import { TopBar } from "@/components/layout/TopBar";
import { StatsCard } from "@/components/documents/StatsCard";
import { RecentDocuments } from "@/components/documents/RecentDocuments";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import type { DashboardSummary } from "@/types";

export default function DashboardPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Fetch all documents (up to 500) to compute the summary on the client
      const result = await listDocuments({ limit: 500 });

      const pending = result.items.filter((d) => d.status === "pending").length;
      const processing = result.items.filter(
        (d) => d.status === "processing"
      ).length;
      const processed = result.items.filter(
        (d) => d.status === "processed"
      ).length;
      const failed = result.items.filter((d) => d.status === "failed").length;

      setSummary({
        total: result.total,
        pending,
        processing,
        processed,
        failed,
        // Most recent 5 documents (already sorted desc by created_at from API)
        recent: result.items.slice(0, 5),
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load dashboard data."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return (
    <div className="flex flex-col">
      <TopBar
        title="Dashboard"
        subtitle="Overview of your document processing pipeline"
      />

      <div className="flex-1 p-6 space-y-6">
        {/* ── Loading ─────────────────────────────────────────────────── */}
        {loading && (
          <div className="flex justify-center py-16">
            <LoadingSpinner label="Loading dashboard…" />
          </div>
        )}

        {/* ── Error ───────────────────────────────────────────────────── */}
        {!loading && error && (
          <ErrorAlert
            message="Could not load dashboard data"
            detail={error}
            onRetry={fetchData}
          />
        )}

        {/* ── Content ─────────────────────────────────────────────────── */}
        {!loading && !error && summary && (
          <>
            {/* Stats row */}
            <section aria-label="Document statistics">
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatsCard
                  label="Total Documents"
                  value={summary.total}
                  icon={<FileText className="h-5 w-5" />}
                  colorClass="text-indigo-400"
                  description="All records in the database"
                />
                <StatsCard
                  label="Pending"
                  value={summary.pending}
                  icon={<Clock className="h-5 w-5" />}
                  colorClass="text-yellow-400"
                  description="Awaiting processing"
                />
                <StatsCard
                  label="Processed"
                  value={summary.processed}
                  icon={<CheckCircle2 className="h-5 w-5" />}
                  colorClass="text-emerald-400"
                  description="Successfully completed"
                />
                <StatsCard
                  label="Failed"
                  value={summary.failed}
                  icon={<XCircle className="h-5 w-5" />}
                  colorClass="text-red-400"
                  description="Encountered errors"
                />
              </div>
            </section>

            {/* Recent documents */}
            <section
              className="rounded-xl border border-white/[0.08] bg-white/[0.02]"
              aria-label="Recent documents"
            >
              <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Recent Documents
                  </h2>
                  <p className="text-xs text-white/30">
                    Last 5 records added to the database
                  </p>
                </div>
                <button
                  onClick={fetchData}
                  className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-white/40 hover:bg-white/[0.05] hover:text-white/70 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500"
                  title="Refresh"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Refresh
                </button>
              </div>
              <div className="px-5 py-2">
                <RecentDocuments documents={summary.recent} />
              </div>
            </section>

            {/* Phase note */}
            <div className="rounded-lg border border-white/[0.06] bg-indigo-600/5 p-4">
              <p className="text-xs text-white/30">
                <span className="font-semibold text-indigo-400">
                  Phase 1 — Foundation:
                </span>{" "}
                Document records are created via the API (
                <code className="font-mono text-white/50">
                  POST /api/documents
                </code>
                ). File ingestion, OCR, and automated processing are coming in
                Phase 2.
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
