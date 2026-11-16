/**
 * PARASITE — Document Library Page (/documents)
 * ================================================
 * Searchable, filterable list of document records from the live API.
 * Supports:
 * - Search by filename
 * - Filter by status
 * - Loading, empty, and error states
 * - Link to individual document detail
 */

"use client";

import { useCallback, useEffect, useState } from "react";
import { Search, Filter, Upload } from "lucide-react";

import { listDocuments } from "@/lib/api";
import { TopBar } from "@/components/layout/TopBar";
import { DocumentRow } from "@/components/documents/DocumentRow";
import { UploadModal } from "@/components/documents/UploadModal";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import type { Document, DocumentStatus } from "@/types";

const STATUS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "", label: "All Statuses" },
  { value: "pending", label: "Pending" },
  { value: "processing", label: "Processing" },
  { value: "processed", label: "Processed" },
  { value: "duplicate", label: "Duplicate" },
  { value: "review_required", label: "Review Required" },
  { value: "failed", label: "Failed" },
];

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<DocumentStatus | "">("");

  const fetchDocuments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await listDocuments({
        search: search || undefined,
        status: statusFilter || undefined,
        limit: 200,
      });
      setDocuments(result.items);
      setTotal(result.total);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to fetch documents."
      );
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  // Debounced re-fetch on filter changes
  useEffect(() => {
    const timer = setTimeout(fetchDocuments, 300);
    return () => clearTimeout(timer);
  }, [fetchDocuments]);

  return (
    <div className="flex flex-col">
      <TopBar
        title="Documents"
        subtitle={`${total} record${total !== 1 ? "s" : ""} in the database`}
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
              placeholder="Search by filename…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-white/[0.08] bg-white/[0.04] pl-10 pr-4 py-2 text-sm text-white placeholder-white/25 focus:border-indigo-500/50 focus:outline-none focus:ring-1 focus:ring-indigo-500/30 transition-colors"
              aria-label="Search documents by filename"
            />
          </div>

          {/* Status filter */}
          <div className="relative flex items-center gap-2">
            <Filter className="h-4 w-4 text-white/30" aria-hidden="true" />
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as DocumentStatus | "")
              }
              className="rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-sm text-white/70 focus:border-indigo-500/50 focus:outline-none focus:ring-1 focus:ring-indigo-500/30 appearance-none pr-8 cursor-pointer transition-colors"
              aria-label="Filter by status"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[#1a1a1e]">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Upload Button */}
          <button
            type="button"
            onClick={() => setIsUploadOpen(true)}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 transition-colors whitespace-nowrap"
          >
            <Upload className="h-4 w-4" />
            Upload Document
          </button>
        </div>

        <UploadModal
          isOpen={isUploadOpen}
          onClose={() => setIsUploadOpen(false)}
          onUploaded={() => {
            fetchDocuments();
          }}
        />

        {/* ── Loading ───────────────────────────────────────────────── */}
        {loading && (
          <div className="flex justify-center py-16">
            <LoadingSpinner label="Loading documents…" />
          </div>
        )}

        {/* ── Error ─────────────────────────────────────────────────── */}
        {!loading && error && (
          <ErrorAlert
            message="Could not load documents"
            detail={error}
            onRetry={fetchDocuments}
          />
        )}

        {/* ── Empty ─────────────────────────────────────────────────── */}
        {!loading && !error && documents.length === 0 && (
          <EmptyState
            title={search || statusFilter ? "No matching documents" : "No documents yet"}
            description={
              search || statusFilter
                ? "Try adjusting your search or filter criteria."
                : "Create your first document record using the API: POST /api/documents"
            }
          />
        )}

        {/* ── Table ─────────────────────────────────────────────────── */}
        {!loading && !error && documents.length > 0 && (
          <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.02]">
            <div className="overflow-x-auto">
              <table className="min-w-full" aria-label="Document records">
                <thead>
                  <tr className="border-b border-white/[0.08] bg-white/[0.03]">
                    <th
                      scope="col"
                      className="py-3 pl-4 pr-3 text-left text-xs font-semibold uppercase tracking-wider text-white/40 sm:pl-6"
                    >
                      Filename
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wider text-white/40"
                    >
                      Type
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wider text-white/40"
                    >
                      Size
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wider text-white/40"
                    >
                      Status
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-3 pr-4 text-left text-xs font-semibold uppercase tracking-wider text-white/40 sm:pr-6"
                    >
                      Created
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {documents.map((doc) => (
                    <DocumentRow key={doc.id} document={doc} />
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-white/[0.06] px-6 py-3">
              <p className="text-xs text-white/30">
                Showing {documents.length} of {total} records
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
