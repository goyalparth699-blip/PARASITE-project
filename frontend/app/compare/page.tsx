"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, FileText, GitCompare } from "lucide-react";

import { compareDocuments, getComparisons, listDocuments } from "@/lib/api";
import { formatDate, formatFileSize, timeAgo } from "@/lib/utils";
import { TopBar } from "@/components/layout/TopBar";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import { EmptyState } from "@/components/ui/EmptyState";
import type { Document, DocumentComparisonResult } from "@/types";

function normalizeSimilarityScore(raw: number | undefined | null): number {
  if (raw == null || Number.isNaN(raw)) return 0;
  const pct = raw <= 1 ? raw * 100 : raw;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

function valuesMatch(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if ((a === null || a === undefined || a === "") && (b === null || b === undefined || b === "")) {
    return true;
  }
  if (typeof a === "string" && typeof b === "string") {
    return a.trim() === b.trim();
  }
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return String(a) === String(b);
  }
}

function formatFieldValue(value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function formatFieldLabel(key: string): string {
  return key
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export default function ComparePage() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [comparisons, setComparisons] = useState<DocumentComparisonResult[]>([]);
  const [docAId, setDocAId] = useState<string>("");
  const [docBId, setDocBId] = useState<string>("");
  const [activeComparison, setActiveComparison] =
    useState<DocumentComparisonResult | null>(null);

  const [loading, setLoading] = useState(true);
  const [comparing, setComparing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyLoadedData = useCallback(
    (docsResponse: { items: Document[] }, comparisonsList: DocumentComparisonResult[]) => {
      setDocuments(docsResponse.items);
      setComparisons(comparisonsList);

      if (docsResponse.items.length >= 2) {
        setDocAId((prev) => prev || docsResponse.items[0].id);
        setDocBId((prev) => prev || docsResponse.items[1].id);
      } else if (docsResponse.items.length === 1) {
        setDocAId((prev) => prev || docsResponse.items[0].id);
      }

      if (comparisonsList.length > 0) {
        setActiveComparison((prev) => prev ?? comparisonsList[0]);
      }
    },
    []
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [docsResponse, comparisonsList] = await Promise.all([
        listDocuments({ limit: 200 }),
        getComparisons(),
      ]);
      applyLoadedData(docsResponse, comparisonsList);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load documents and comparison history."
      );
    } finally {
      setLoading(false);
    }
  }, [applyLoadedData]);

  useEffect(() => {
    let active = true;

    Promise.all([listDocuments({ limit: 200 }), getComparisons()])
      .then(([docsResponse, comparisonsList]) => {
        if (!active) return;
        applyLoadedData(docsResponse, comparisonsList);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load documents and comparison history."
        );
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applyLoadedData]);

  const documentMap = useMemo(() => {
    const map = new Map<string, Document>();
    for (const doc of documents) {
      map.set(doc.id, doc);
    }
    return map;
  }, [documents]);

  const selectedDocA = docAId ? documentMap.get(docAId) : undefined;
  const selectedDocB = docBId ? documentMap.get(docBId) : undefined;

  const getDocumentName = useCallback(
    (id: string): string => {
      return documentMap.get(id)?.original_filename ?? `Document (${id.slice(0, 8)})`;
    },
    [documentMap]
  );

  const handleCompare = async () => {
    if (!docAId || !docBId || docAId === docBId || comparing) return;

    setComparing(true);
    setError(null);
    try {
      const result = await compareDocuments(docAId, docBId);
      setActiveComparison(result);
      setComparisons((prev) => [
        result,
        ...prev.filter((item) => item.id !== result.id),
      ]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to compare documents."
      );
    } finally {
      setComparing(false);
    }
  };

  const handleSelectPreviousComparison = (item: DocumentComparisonResult) => {
    setActiveComparison(item);
    if (documentMap.has(item.document_a_id)) {
      setDocAId(item.document_a_id);
    }
    if (documentMap.has(item.document_b_id)) {
      setDocBId(item.document_b_id);
    }
  };

  const diffEntries = useMemo(() => {
    if (!activeComparison?.result?.field_diffs) return [];
    return Object.entries(activeComparison.result.field_diffs).map(
      ([field, values]) => {
        const isMatch = valuesMatch(values?.a, values?.b);
        return {
          field,
          label: formatFieldLabel(field),
          valueA: formatFieldValue(values?.a),
          valueB: formatFieldValue(values?.b),
          isMatch,
        };
      }
    );
  }, [activeComparison]);

  const matchCount = useMemo(
    () => diffEntries.filter((entry) => entry.isMatch).length,
    [diffEntries]
  );

  const diffCount = diffEntries.length - matchCount;

  const similarityPercent = normalizeSimilarityScore(
    activeComparison?.result?.similarity_score
  );

  const similarityTone = useMemo(() => {
    if (similarityPercent >= 75) {
      return {
        bar: "bg-emerald-500",
        text: "text-emerald-400",
        badge: "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30",
        label: "High Similarity",
      };
    }
    if (similarityPercent >= 40) {
      return {
        bar: "bg-indigo-500",
        text: "text-indigo-400",
        badge: "bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/30",
        label: "Moderate Similarity",
      };
    }
    return {
      bar: "bg-red-500",
      text: "text-red-400",
      badge: "bg-red-500/15 text-red-300 ring-1 ring-red-500/30",
      label: "Low Similarity",
    };
  }, [similarityPercent]);

  const isSameDocument = Boolean(docAId && docBId && docAId === docBId);
  const canCompare = Boolean(docAId && docBId && !isSameDocument && !comparing);

  return (
    <div className="min-h-screen bg-[#0d0d0f] text-white">
      <TopBar
        title="Document Comparison"
        subtitle="Compare extracted metadata, field differences, and AI similarity across documents"
      />

      <div className="mx-auto max-w-7xl space-y-6 px-6 py-6">
        {error && (
          <ErrorAlert message={error} onRetry={() => void loadData()} />
        )}

        {loading ? (
          <div className="flex min-h-[360px] items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.02]">
            <LoadingSpinner label="Loading documents and comparisons..." />
          </div>
        ) : (
          <>
            {/* Document Selector & Action Card */}
            <section className="rounded-xl border border-white/[0.08] bg-[#0d0d0f] p-6 shadow-xl shadow-black/20">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-600/20 text-indigo-400 ring-1 ring-indigo-500/30">
                    <GitCompare className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold text-white">
                      Select Documents to Compare
                    </h2>
                    <p className="text-xs text-white/50">
                      Choose two documents from your library to run a field-level diff and AI summary.
                    </p>
                  </div>
                </div>
              </div>

              {documents.length < 2 ? (
                <EmptyState
                  title="At least two documents required"
                  description="Upload at least two documents in your PARASITE library to run a side-by-side comparison."
                />
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 items-center gap-4 lg:grid-cols-[1fr_auto_1fr]">
                    {/* Document A Selector */}
                    <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
                      <label
                        htmlFor="document-a-select"
                        className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-indigo-300"
                      >
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        Document A (Baseline)
                      </label>
                      <select
                        id="document-a-select"
                        value={docAId}
                        onChange={(e) => setDocAId(e.target.value)}
                        className="w-full rounded-lg border border-white/[0.12] bg-[#141418] px-3 py-2.5 text-sm text-white transition-colors focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="">Select first document...</option>
                        {documents.map((doc) => (
                          <option key={doc.id} value={doc.id}>
                            {doc.original_filename}
                            {doc.document_type ? ` (${doc.document_type})` : ""}
                          </option>
                        ))}
                      </select>
                      {selectedDocA && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-white/45">
                          <span className="rounded bg-white/[0.05] px-2 py-0.5 text-white/70">
                            {selectedDocA.document_type || "Uncategorized"}
                          </span>
                          <span>{formatFileSize(selectedDocA.file_size_bytes)}</span>
                          <span>•</span>
                          <span className="capitalize">{selectedDocA.status.replace("_", " ")}</span>
                        </div>
                      )}
                    </div>

                    {/* Direction Arrow */}
                    <div className="flex justify-center">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full border border-indigo-500/30 bg-indigo-500/10 text-indigo-400">
                        <ArrowRight
                          className="h-4 w-4 rotate-90 lg:rotate-0"
                          aria-hidden="true"
                        />
                      </div>
                    </div>

                    {/* Document B Selector */}
                    <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
                      <label
                        htmlFor="document-b-select"
                        className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-indigo-300"
                      >
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        Document B (Target)
                      </label>
                      <select
                        id="document-b-select"
                        value={docBId}
                        onChange={(e) => setDocBId(e.target.value)}
                        className="w-full rounded-lg border border-white/[0.12] bg-[#141418] px-3 py-2.5 text-sm text-white transition-colors focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="">Select second document...</option>
                        {documents.map((doc) => (
                          <option key={doc.id} value={doc.id}>
                            {doc.original_filename}
                            {doc.document_type ? ` (${doc.document_type})` : ""}
                          </option>
                        ))}
                      </select>
                      {selectedDocB && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-white/45">
                          <span className="rounded bg-white/[0.05] px-2 py-0.5 text-white/70">
                            {selectedDocB.document_type || "Uncategorized"}
                          </span>
                          <span>{formatFileSize(selectedDocB.file_size_bytes)}</span>
                          <span>•</span>
                          <span className="capitalize">{selectedDocB.status.replace("_", " ")}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <p className="text-xs text-white/45">
                      {isSameDocument ? (
                        <span className="text-amber-400">
                          Please choose two different documents to compare.
                        </span>
                      ) : (
                        "Comparison analyzes extracted fields, values, and semantic similarity."
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleCompare()}
                      disabled={!canCompare}
                      className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition-all hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <GitCompare
                        className={`h-4 w-4 ${comparing ? "animate-spin" : ""}`}
                        aria-hidden="true"
                      />
                      {comparing ? "Comparing Documents..." : "Compare Documents"}
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Results + Previous Comparisons Grid */}
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              {/* Comparison Results (Left 2 Columns) */}
              <div className="space-y-6 xl:col-span-2">
                {comparing ? (
                  <div className="flex min-h-[320px] items-center justify-center rounded-xl border border-white/[0.08] bg-[#0d0d0f]">
                    <LoadingSpinner label="Analyzing field differences and computing similarity..." />
                  </div>
                ) : activeComparison ? (
                  <>
                    {/* Similarity Meter & AI Summary */}
                    <section className="rounded-xl border border-white/[0.08] bg-[#0d0d0f] p-6">
                      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                            <span className="truncate">
                              {getDocumentName(activeComparison.document_a_id)}
                            </span>
                            <ArrowRight
                              className="h-4 w-4 flex-shrink-0 text-indigo-400"
                              aria-hidden="true"
                            />
                            <span className="truncate">
                              {getDocumentName(activeComparison.document_b_id)}
                            </span>
                          </div>
                          <p className="text-xs text-white/45">
                            Compared {formatDate(activeComparison.created_at)}
                            {activeComparison.model_used
                              ? ` · Model: ${activeComparison.model_used}`
                              : ""}
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-medium ${similarityTone.badge}`}
                        >
                          {similarityTone.label}
                        </span>
                      </div>

                      {/* Similarity Score Meter (0-100%) */}
                      <div className="mt-5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
                        <div className="mb-2 flex items-baseline justify-between">
                          <span className="text-xs font-medium uppercase tracking-wider text-white/60">
                            Similarity Score
                          </span>
                          <span
                            className={`text-2xl font-bold tabular-nums ${similarityTone.text}`}
                          >
                            {similarityPercent}%
                          </span>
                        </div>
                        <div
                          className="h-3 w-full overflow-hidden rounded-full bg-white/[0.08]"
                          role="progressbar"
                          aria-valuenow={similarityPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label="Document similarity score"
                        >
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${similarityTone.bar}`}
                            style={{ width: `${similarityPercent}%` }}
                          />
                        </div>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-white/45">
                          <span>0%</span>
                          <div className="flex items-center gap-4">
                            <span className="text-emerald-400">
                              {matchCount} matching {matchCount === 1 ? "field" : "fields"}
                            </span>
                            <span className="text-red-400">
                              {diffCount} different {diffCount === 1 ? "field" : "fields"}
                            </span>
                          </div>
                          <span>100%</span>
                        </div>
                      </div>

                      {/* AI Summary */}
                      <div className="mt-5 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.06] p-4">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                          AI Comparison Summary
                        </h3>
                        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-white/85">
                          {activeComparison.result.summary ||
                            "No summary text was provided for this comparison."}
                        </p>
                      </div>
                    </section>

                    {/* Field-by-Field Diff Table */}
                    <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0d0d0f]">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-6 py-4">
                        <div>
                          <h3 className="text-sm font-semibold text-white">
                            Field-by-Field Diff
                          </h3>
                          <p className="text-xs text-white/45">
                            Green rows indicate matching values; red rows highlight discrepancies.
                          </p>
                        </div>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-emerald-300">
                            Match: {matchCount}
                          </span>
                          <span className="rounded-md border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-red-300">
                            Diff: {diffCount}
                          </span>
                        </div>
                      </div>

                      {diffEntries.length === 0 ? (
                        <div className="px-6 py-10 text-center text-sm text-white/45">
                          No structured field differences were returned for this comparison.
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full border-collapse text-left text-sm">
                            <thead>
                              <tr className="border-b border-white/[0.08] bg-white/[0.02] text-xs uppercase tracking-wider text-white/50">
                                <th className="px-5 py-3 font-medium">Field</th>
                                <th className="px-5 py-3 font-medium">
                                  Document A
                                </th>
                                <th className="px-5 py-3 font-medium">
                                  Document B
                                </th>
                                <th className="px-5 py-3 text-right font-medium">
                                  Status
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/[0.06]">
                              {diffEntries.map((entry) => (
                                <tr
                                  key={entry.field}
                                  className={
                                    entry.isMatch
                                      ? "bg-emerald-500/[0.06] hover:bg-emerald-500/[0.1]"
                                      : "bg-red-500/[0.08] hover:bg-red-500/[0.13]"
                                  }
                                >
                                  <td className="px-5 py-3.5 font-medium text-white">
                                    {entry.label}
                                  </td>
                                  <td
                                    className={`px-5 py-3.5 font-mono text-xs break-words ${
                                      entry.isMatch
                                        ? "text-emerald-200"
                                        : "text-red-200"
                                    }`}
                                  >
                                    {entry.valueA}
                                  </td>
                                  <td
                                    className={`px-5 py-3.5 font-mono text-xs break-words ${
                                      entry.isMatch
                                        ? "text-emerald-200"
                                        : "text-red-200"
                                    }`}
                                  >
                                    {entry.valueB}
                                  </td>
                                  <td className="px-5 py-3.5 text-right">
                                    <span
                                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                        entry.isMatch
                                          ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/30"
                                          : "bg-red-500/20 text-red-300 ring-1 ring-red-500/30"
                                      }`}
                                    >
                                      {entry.isMatch ? "Match" : "Different"}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </section>
                  </>
                ) : (
                  <div className="rounded-xl border border-white/[0.08] bg-[#0d0d0f] p-6">
                    <EmptyState
                      title="No comparison selected"
                      description="Select two documents above and click Compare Documents, or choose a past comparison from the history list."
                    />
                  </div>
                )}
              </div>

              {/* Previous Comparisons List (Right Column) */}
              <aside className="rounded-xl border border-white/[0.08] bg-[#0d0d0f] p-5">
                <div className="mb-4 flex items-center justify-between border-b border-white/[0.08] pb-3">
                  <div>
                    <h2 className="text-sm font-semibold text-white">
                      Previous Comparisons
                    </h2>
                    <p className="text-xs text-white/45">
                      {comparisons.length} saved{" "}
                      {comparisons.length === 1 ? "comparison" : "comparisons"}
                    </p>
                  </div>
                  <GitCompare
                    className="h-4 w-4 text-indigo-400"
                    aria-hidden="true"
                  />
                </div>

                {comparisons.length === 0 ? (
                  <div className="py-12 text-center">
                    <p className="text-sm font-medium text-white/60">
                      No previous comparisons
                    </p>
                    <p className="mt-1 text-xs text-white/40">
                      Completed document comparisons will appear here for quick review.
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-2.5" role="list">
                    {comparisons.map((item) => {
                      const isSelected = activeComparison?.id === item.id;
                      const score = normalizeSimilarityScore(
                        item.result?.similarity_score
                      );
                      const scoreBadgeClass =
                        score >= 75
                          ? "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30"
                          : score >= 40
                          ? "bg-indigo-500/15 text-indigo-300 ring-indigo-500/30"
                          : "bg-red-500/15 text-red-300 ring-red-500/30";

                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => handleSelectPreviousComparison(item)}
                            className={`w-full rounded-xl border p-3.5 text-left transition-all ${
                              isSelected
                                ? "border-indigo-500/50 bg-indigo-600/15 ring-1 ring-indigo-500/30"
                                : "border-white/[0.08] bg-white/[0.02] hover:border-white/[0.16] hover:bg-white/[0.04]"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center gap-1.5 text-xs font-medium text-white">
                                  <FileText
                                    className="h-3.5 w-3.5 flex-shrink-0 text-indigo-400"
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">
                                    {getDocumentName(item.document_a_id)}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 text-xs font-medium text-white/80">
                                  <ArrowRight
                                    className="h-3.5 w-3.5 flex-shrink-0 text-white/40"
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">
                                    {getDocumentName(item.document_b_id)}
                                  </span>
                                </div>
                              </div>
                              <span
                                className={`flex-shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ${scoreBadgeClass}`}
                              >
                                {score}%
                              </span>
                            </div>

                            {item.result?.summary && (
                              <p className="mt-2 line-clamp-2 text-xs text-white/50">
                                {item.result.summary}
                              </p>
                            )}

                            <div className="mt-2.5 flex items-center justify-between text-[11px] text-white/35">
                              <span>{timeAgo(item.created_at)}</span>
                              {item.model_used && (
                                <span className="truncate pl-2">
                                  {item.model_used}
                                </span>
                              )}
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </aside>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
