/**
 * PARASITE — Advanced Document Library Page (/documents)
 * =========================================================
 * Full-featured document management interface with:
 * - Deterministic clean filename display
 * - Advanced multi-criteria filtering (Type, Status, File Type, Date Range, Duplicates, Review)
 * - Sort by Filename, Type, File Size, Date, Status, Confidence (Asc / Desc)
 * - Active filter chips with individual remove and "Clear All"
 * - Table vs. Cards view mode switcher
 * - Dynamic count indicator ("Showing X of Y documents")
 * - Direct upload trigger and empty states
 */

"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Search,
  Filter,
  Upload,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  X,
  LayoutGrid,
  List,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";

import { listDocuments } from "@/lib/api";
import { TopBar } from "@/components/layout/TopBar";
import { DocumentRow } from "@/components/documents/DocumentRow";
import { DocumentCard } from "@/components/documents/DocumentCard";
import { UploadModal } from "@/components/documents/UploadModal";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import type { Document, DocumentStatus } from "@/types";

const STATUS_OPTIONS = [
  { value: "", label: "All Statuses" },
  { value: "processed", label: "Processed" },
  { value: "review_required", label: "Review Required" },
  { value: "duplicate", label: "Duplicate" },
  { value: "pending", label: "Pending" },
  { value: "processing", label: "Processing" },
  { value: "failed", label: "Failed" },
];

const TYPE_OPTIONS = [
  { value: "", label: "All Document Types" },
  { value: "Invoices", label: "Invoices" },
  { value: "Certificates", label: "Certificates" },
  { value: "Reports", label: "Reports" },
  { value: "Applications", label: "Applications" },
  { value: "Identity", label: "Identity" },
  { value: "Other", label: "Other" },
];

const FILE_TYPE_OPTIONS = [
  { value: "", label: "All File Formats" },
  { value: "pdf", label: "PDF Documents (.pdf)" },
  { value: "docx", label: "Word Documents (.docx)" },
  { value: "image", label: "Images (.png, .jpg, .tiff)" },
  { value: "text", label: "Plain Text (.txt)" },
];

const DATE_RANGE_OPTIONS = [
  { value: "", label: "All Time" },
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
];

const SORT_OPTIONS = [
  { value: "created_at", label: "Date Added" },
  { value: "original_filename", label: "Filename" },
  { value: "document_type", label: "Category / Type" },
  { value: "file_size_bytes", label: "File Size" },
  { value: "status", label: "Processing Status" },
  { value: "confidence_score", label: "AI Confidence" },
];

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  // View state: table vs cards
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");

  // Filter states
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [fileTypeFilter, setFileTypeFilter] = useState<string>("");
  const [dateRangeFilter, setDateRangeFilter] = useState<string>("");
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);
  const [reviewOnly, setReviewOnly] = useState(false);

  // Sorting
  const [sortBy, setSortBy] = useState<string>("created_at");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  const hasActiveFilters = Boolean(
    search ||
      statusFilter ||
      typeFilter ||
      fileTypeFilter ||
      dateRangeFilter ||
      duplicatesOnly ||
      reviewOnly
  );

  const clearAllFilters = () => {
    setSearch("");
    setStatusFilter("");
    setTypeFilter("");
    setFileTypeFilter("");
    setDateRangeFilter("");
    setDuplicatesOnly(false);
    setReviewOnly(false);
    setSortBy("created_at");
    setSortOrder("desc");
  };

  const fetchDocuments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await listDocuments({
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        document_type: typeFilter || undefined,
        file_type: fileTypeFilter || undefined,
        is_duplicate: duplicatesOnly ? true : undefined,
        review_required: reviewOnly ? true : undefined,
        date_range: dateRangeFilter || undefined,
        sort_by: sortBy,
        sort_order: sortOrder,
        limit: 250,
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
  }, [
    search,
    statusFilter,
    typeFilter,
    fileTypeFilter,
    duplicatesOnly,
    reviewOnly,
    dateRangeFilter,
    sortBy,
    sortOrder,
  ]);

  // Debounce API query updates
  useEffect(() => {
    const timer = setTimeout(fetchDocuments, 200);
    return () => clearTimeout(timer);
  }, [fetchDocuments]);

  return (
    <div className="flex flex-col">
      <TopBar
        title="Documents Library"
        subtitle={`Repository archive · Showing ${documents.length} of ${total} documents`}
      />

      <div className="flex-1 p-6 space-y-4">
        {/* ── Main Control Bar ────────────────────────────────────────── */}
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 space-y-3">
          {/* Row 1: Search & Primary Action */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center justify-between">
            {/* Search Input */}
            <div className="relative flex-1 max-w-xl">
              <Search
                className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40"
                aria-hidden="true"
              />
              <input
                type="search"
                placeholder="Search by filename, category, or document ID…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-lg border border-white/[0.08] bg-white/[0.04] pl-10 pr-4 py-2 text-sm text-white placeholder-white/30 focus:border-indigo-500/50 focus:outline-none focus:ring-1 focus:ring-indigo-500/30 transition-colors"
                aria-label="Search documents"
              />
            </div>

            {/* View Mode & Upload */}
            <div className="flex items-center gap-2">
              {/* View Switcher */}
              <div className="flex items-center rounded-lg border border-white/[0.08] bg-white/[0.03] p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  className={`rounded p-1.5 transition-colors ${
                    viewMode === "table"
                      ? "bg-indigo-600 text-white"
                      : "text-white/40 hover:text-white"
                  }`}
                  title="Table view"
                >
                  <List className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("cards")}
                  className={`rounded p-1.5 transition-colors ${
                    viewMode === "cards"
                      ? "bg-indigo-600 text-white"
                      : "text-white/40 hover:text-white"
                  }`}
                  title="Grid cards view"
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
              </div>

              {/* Refresh */}
              <button
                type="button"
                onClick={fetchDocuments}
                className="rounded-lg border border-white/[0.08] bg-white/[0.03] p-2 text-white/50 hover:bg-white/[0.06] hover:text-white transition-colors"
                title="Refresh"
              >
                <RefreshCw className="h-4 w-4" />
              </button>

              {/* Upload Button */}
              <button
                type="button"
                onClick={() => setIsUploadOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-500 transition-colors whitespace-nowrap"
              >
                <Upload className="h-4 w-4" />
                Upload Document
              </button>
            </div>
          </div>

          {/* Row 2: Comprehensive Filter Dropdowns & Sorter */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6 pt-2 border-t border-white/[0.04]">
            {/* Type Filter */}
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-lg border border-white/[0.08] bg-[#161722] px-2.5 py-1.5 text-xs text-white/80 focus:border-indigo-500/50 focus:outline-none"
              aria-label="Filter by type"
            >
              {TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-white/[0.08] bg-[#161722] px-2.5 py-1.5 text-xs text-white/80 focus:border-indigo-500/50 focus:outline-none"
              aria-label="Filter by status"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {/* File Format Filter */}
            <select
              value={fileTypeFilter}
              onChange={(e) => setFileTypeFilter(e.target.value)}
              className="rounded-lg border border-white/[0.08] bg-[#161722] px-2.5 py-1.5 text-xs text-white/80 focus:border-indigo-500/50 focus:outline-none"
              aria-label="Filter by format"
            >
              {FILE_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {/* Date Range Filter */}
            <select
              value={dateRangeFilter}
              onChange={(e) => setDateRangeFilter(e.target.value)}
              className="rounded-lg border border-white/[0.08] bg-[#161722] px-2.5 py-1.5 text-xs text-white/80 focus:border-indigo-500/50 focus:outline-none"
              aria-label="Filter by date range"
            >
              {DATE_RANGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {/* Sort Field */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-lg border border-white/[0.08] bg-[#161722] px-2.5 py-1.5 text-xs text-white/80 focus:border-indigo-500/50 focus:outline-none"
              aria-label="Sort by field"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  Sort: {opt.label}
                </option>
              ))}
            </select>

            {/* Sort Order Toggle */}
            <button
              type="button"
              onClick={() =>
                setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))
              }
              className="inline-flex items-center justify-between rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-white/70 hover:bg-white/[0.06] hover:text-white transition-colors"
            >
              <span>{sortOrder === "asc" ? "Ascending" : "Descending"}</span>
              {sortOrder === "asc" ? (
                <ArrowUp className="h-3.5 w-3.5 text-indigo-400" />
              ) : (
                <ArrowDown className="h-3.5 w-3.5 text-indigo-400" />
              )}
            </button>
          </div>

          {/* Row 3: Quick Filter Toggles & Active Filter Chips */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {/* Quick Check Toggles */}
            <div className="flex items-center gap-4 text-xs text-white/70">
              <label className="flex items-center gap-1.5 cursor-pointer hover:text-white">
                <input
                  type="checkbox"
                  checked={reviewOnly}
                  onChange={(e) => setReviewOnly(e.target.checked)}
                  className="rounded border-white/20 bg-white/10 text-indigo-600 focus:ring-0"
                />
                <span>Review Needed</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer hover:text-white">
                <input
                  type="checkbox"
                  checked={duplicatesOnly}
                  onChange={(e) => setDuplicatesOnly(e.target.checked)}
                  className="rounded border-white/20 bg-white/10 text-indigo-600 focus:ring-0"
                />
                <span>Duplicates Only</span>
              </label>
            </div>

            {/* Count indicator */}
            <div className="text-xs text-white/40">
              Showing <span className="text-white/80 font-medium">{documents.length}</span> of{" "}
              <span className="text-white/80 font-medium">{total}</span> documents
            </div>
          </div>

          {/* Active Filter Chips */}
          {hasActiveFilters && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.04]">
              <span className="text-[11px] uppercase tracking-wider text-white/40 font-semibold mr-1">
                Active:
              </span>

              {search && (
                <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/15 border border-indigo-500/30 px-2 py-0.5 text-xs text-indigo-300">
                  Search: "{search}"
                  <button onClick={() => setSearch("")} className="hover:text-white">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}

              {typeFilter && (
                <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/15 border border-indigo-500/30 px-2 py-0.5 text-xs text-indigo-300">
                  Type: {typeFilter}
                  <button onClick={() => setTypeFilter("")} className="hover:text-white">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}

              {statusFilter && (
                <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/15 border border-indigo-500/30 px-2 py-0.5 text-xs text-indigo-300">
                  Status: {statusFilter}
                  <button onClick={() => setStatusFilter("")} className="hover:text-white">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}

              {fileTypeFilter && (
                <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/15 border border-indigo-500/30 px-2 py-0.5 text-xs text-indigo-300">
                  Format: {fileTypeFilter.toUpperCase()}
                  <button onClick={() => setFileTypeFilter("")} className="hover:text-white">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}

              {dateRangeFilter && (
                <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/15 border border-indigo-500/30 px-2 py-0.5 text-xs text-indigo-300">
                  Date: {dateRangeFilter}
                  <button onClick={() => setDateRangeFilter("")} className="hover:text-white">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}

              {reviewOnly && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-xs text-amber-300">
                  Review Needed
                  <button onClick={() => setReviewOnly(false)} className="hover:text-white">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}

              {duplicatesOnly && (
                <span className="inline-flex items-center gap-1 rounded-md bg-purple-500/15 border border-purple-500/30 px-2 py-0.5 text-xs text-purple-300">
                  Duplicates Only
                  <button onClick={() => setDuplicatesOnly(false)} className="hover:text-white">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}

              <button
                type="button"
                onClick={clearAllFilters}
                className="text-xs text-white/50 hover:text-white underline underline-offset-2 ml-1"
              >
                Clear all filters
              </button>
            </div>
          )}
        </div>

        {/* ── Loading ───────────────────────────────────────────────── */}
        {loading && (
          <div className="flex justify-center py-16">
            <LoadingSpinner label="Filtering document records…" />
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
            title={hasActiveFilters ? "No matching documents found" : "No documents yet"}
            description={
              hasActiveFilters
                ? "Try adjusting your search criteria, clearing filter chips, or upload a new file."
                : "Upload your first document or start the automated folder watcher."
            }
            action={
              hasActiveFilters ? (
                <button
                  onClick={clearAllFilters}
                  className="rounded-lg border border-white/[0.1] bg-white/[0.05] px-4 py-2 text-xs font-medium text-white hover:bg-white/[0.1] transition-colors"
                >
                  Clear Filters
                </button>
              ) : (
                <button
                  onClick={() => setIsUploadOpen(true)}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 transition-colors"
                >
                  <Upload className="h-4 w-4" />
                  Upload Document
                </button>
              )
            }
          />
        )}

        {/* ── Documents Content ─────────────────────────────────────── */}
        {!loading && !error && documents.length > 0 && (
          <>
            {viewMode === "table" ? (
              <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.02]">
                <div className="overflow-x-auto">
                  <table className="min-w-full" aria-label="Document records">
                    <thead>
                      <tr className="border-b border-white/[0.08] bg-white/[0.03]">
                        <th
                          scope="col"
                          className="py-3 pl-4 pr-3 text-left text-xs font-semibold uppercase tracking-wider text-white/40 sm:pl-6"
                        >
                          Clean Document Name
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wider text-white/40"
                        >
                          Category
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wider text-white/40"
                        >
                          Format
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
                          className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wider text-white/40"
                        >
                          Confidence
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wider text-white/40"
                        >
                          Ingested
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-3 pr-4 text-right text-xs font-semibold uppercase tracking-wider text-white/40 sm:pr-6"
                        >
                          Actions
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
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {documents.map((doc) => (
                  <DocumentCard key={doc.id} document={doc} />
                ))}
              </div>
            )}
          </>
        )}

        <UploadModal
          isOpen={isUploadOpen}
          onClose={() => setIsUploadOpen(false)}
          onUploaded={() => {
            fetchDocuments();
          }}
        />
      </div>
    </div>
  );
}
