/**
 * PARASITE — Activity Logs Page (/logs)
 * =======================================
 * Live audit trail displaying recent processing events across all documents.
 * Fetches real events from the backend GET /api/logs endpoint.
 */

"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Activity,
  Filter,
  RefreshCw,
  Search,
  ExternalLink,
} from "lucide-react";

import { getRecentLogs, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { TopBar } from "@/components/layout/TopBar";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import { formatDate } from "@/lib/utils";
import type { ProcessingLog } from "@/types";

export default function LogsPage() {
  const { user } = useAuth();
  const [logs, setLogs] = useState<ProcessingLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [stageFilter, setStageFilter] = useState("");

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getRecentLogs(200);
      setLogs(data);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to load activity logs."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs, user?.id]);

  // Derived filter list
  const filteredLogs = logs.filter((log) => {
    if (statusFilter && log.status !== statusFilter) return false;
    if (stageFilter && log.stage !== stageFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      const matchMsg = log.message.toLowerCase().includes(q);
      const matchStage = log.stage.toLowerCase().includes(q);
      const matchDoc = log.document_id.toLowerCase().includes(q);
      if (!matchMsg && !matchStage && !matchDoc) return false;
    }
    return true;
  });

  const availableStages = Array.from(new Set(logs.map((l) => l.stage))).sort();
  const availableStatuses = Array.from(new Set(logs.map((l) => l.status))).sort();

  return (
    <div className="flex flex-col">
      <TopBar
        title="Activity"
        subtitle={`History of all document processing events and system actions (${logs.length} events)`}
      />

      <div className="flex-1 p-6 space-y-4">
        {/* ── Filters ───────────────────────────────────────────────── */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          {/* Search */}
          <div className="relative flex-1">
            <Search
              className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30"
              aria-hidden="true"
            />
            <input
              type="search"
              placeholder="Search logs by message or document ID…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-white/[0.08] bg-white/[0.04] pl-10 pr-4 py-2 text-sm text-white placeholder-white/25 focus:border-indigo-500/50 focus:outline-none focus:ring-1 focus:ring-indigo-500/30 transition-colors"
            />
          </div>

          {/* Stage filter */}
          <div className="relative flex items-center gap-2">
            <Filter className="h-4 w-4 text-white/30" aria-hidden="true" />
            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-sm text-white/70 focus:border-indigo-500/50 focus:outline-none focus:ring-1 focus:ring-indigo-500/30 appearance-none pr-8 cursor-pointer transition-colors"
            >
              <option value="" className="bg-[#1a1a1e]">All Stages</option>
              {availableStages.map((stage) => (
                <option key={stage} value={stage} className="bg-[#1a1a1e]">
                  {stage}
                </option>
              ))}
            </select>
          </div>

          {/* Status filter */}
          <div className="relative flex items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-sm text-white/70 focus:border-indigo-500/50 focus:outline-none focus:ring-1 focus:ring-indigo-500/30 appearance-none pr-8 cursor-pointer transition-colors"
            >
              <option value="" className="bg-[#1a1a1e]">All Statuses</option>
              {availableStatuses.map((st) => (
                <option key={st} value={st} className="bg-[#1a1a1e]">
                  {st}
                </option>
              ))}
            </select>
          </div>

          {/* Refresh */}
          <button
            onClick={fetchLogs}
            className="flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-sm text-white/70 hover:bg-white/[0.08] hover:text-white transition-colors"
            title="Refresh logs"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Refresh</span>
          </button>
        </div>

        {/* Loading */}
        {loading && (
          <div className="flex justify-center py-16">
            <LoadingSpinner label="Loading audit logs…" />
          </div>
        )}

        {/* Error */}
        {!loading && error && (
          <ErrorAlert
            message="Could not load logs"
            detail={error}
            onRetry={fetchLogs}
          />
        )}

        {/* Empty */}
        {!loading && !error && filteredLogs.length === 0 && (
          <EmptyState
            title={logs.length === 0 ? "No activity logs yet" : "No matching logs"}
            description={
              logs.length === 0
                ? "Logs are automatically generated as documents pass through the ingestion pipeline."
                : "Try adjusting your search query or status filter."
            }
          />
        )}

        {/* Logs Table */}
        {!loading && !error && filteredLogs.length > 0 && (
          <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.02]">
            <div className="overflow-x-auto">
              <table className="min-w-full" aria-label="Activity logs table">
                <thead>
                  <tr className="border-b border-white/[0.08] bg-white/[0.03]">
                    <th
                      scope="col"
                      className="py-3 pl-4 pr-3 text-left text-xs font-semibold uppercase tracking-wider text-white/40 sm:pl-6"
                    >
                      Timestamp
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wider text-white/40"
                    >
                      Stage
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wider text-white/40"
                    >
                      Status
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wider text-white/40"
                    >
                      Message
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-3 pr-4 text-left text-xs font-semibold uppercase tracking-wider text-white/40 sm:pr-6"
                    >
                      Document
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredLogs.map((log) => (
                    <tr
                      key={log.id}
                      className="group transition-colors hover:bg-white/[0.03]"
                    >
                      {/* Timestamp */}
                      <td className="py-3 pl-4 pr-3 sm:pl-6 text-xs text-white/40 font-mono tabular-nums whitespace-nowrap">
                        {formatDate(log.created_at)}
                      </td>

                      {/* Stage */}
                      <td className="px-3 py-3 text-xs font-mono font-medium uppercase tracking-wider text-white/70">
                        {log.stage}
                      </td>

                      {/* Status */}
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-mono uppercase ${
                            log.status === "failed" || log.status === "error"
                              ? "bg-red-500/20 text-red-300 ring-1 ring-red-500/30"
                              : log.status === "duplicate"
                              ? "bg-purple-500/20 text-purple-300 ring-1 ring-purple-500/30"
                              : log.status === "review_required"
                              ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/30"
                              : "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/30"
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>

                      {/* Message */}
                      <td className="px-3 py-3 text-xs text-white/70 max-w-md break-words">
                        {log.message}
                      </td>

                      {/* Document link */}
                      <td className="px-3 py-3 pr-4 sm:pr-6">
                        <Link
                          href={`/documents/${log.document_id}`}
                          className="inline-flex items-center gap-1 text-xs font-mono text-indigo-400 hover:text-indigo-300 transition-colors"
                        >
                          <span>{log.document_id.slice(0, 8)}…</span>
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-white/[0.06] px-6 py-3">
              <p className="text-xs text-white/30">
                Showing {filteredLogs.length} of {logs.length} logged events
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
