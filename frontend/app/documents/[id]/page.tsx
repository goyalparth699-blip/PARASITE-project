/**
 * PARASITE — Document Viewer & Details Page (/documents/[id])
 * ==============================================================
 * Comprehensive split-screen document experience:
 * - Left pane: Interactive in-app preview (PDF, Image, Text, or clear unsupported card)
 * - Right pane: Human-first document understanding (What is this, Summary, Key Information,
 *   Status action banner, Extracted Text, History, and Collapsible Technical Details)
 * - Responsive: 2-column desktop split, stacked preview-first mobile layout
 */

"use client";

import { Suspense, use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, ExternalLink, RefreshCw } from "lucide-react";

import { getDocument, getDownloadUrl, ApiError } from "@/lib/api";
import { TopBar } from "@/components/layout/TopBar";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import { DocumentPreviewViewer } from "@/components/documents/DocumentPreviewViewer";
import { DocumentInformationPanel } from "@/components/documents/DocumentInformationPanel";
import type { Document } from "@/types";

function DocumentDetailView({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const id = resolvedParams.id;
  const [document, setDocument] = useState<Document | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; is404: boolean } | null>(null);

  const fetchDoc = () => {
    setLoading(true);
    setError(null);
    getDocument(id)
      .then(setDocument)
      .catch((err) => {
        const is404 = err instanceof ApiError && err.status === 404;
        setError({
          message: is404
            ? `Document '${id}' was not found.`
            : err instanceof Error
            ? err.message
            : "Failed to load document.",
          is404,
        });
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchDoc();
  }, [id]);

  const displayName = document?.stored_filename || document?.original_filename || "Document Viewer";

  return (
    <div className="flex flex-col min-h-screen">
      <TopBar
        title="Document Viewer"
        subtitle={displayName}
      />

      <div className="flex-1 p-6 space-y-4 max-w-[1700px] w-full mx-auto">
        {/* ── Sub-header navigation & actions ─────────────────────────── */}
        <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
          <Link
            href="/documents"
            className="inline-flex items-center gap-2 text-xs font-medium text-white/50 hover:text-white transition-colors rounded-lg px-2.5 py-1.5 hover:bg-white/[0.04]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Documents</span>
          </Link>

          {document && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={fetchDoc}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-white/70 hover:bg-white/[0.06] hover:text-white transition-colors"
                title="Refresh Document Data"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Refresh</span>
              </button>

              <a
                href={getDownloadUrl(document.id)}
                download
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500 transition-colors"
                title="Download Stored Copy"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download</span>
              </a>
            </div>
          )}
        </div>

        {/* ── Loading State ───────────────────────────────────────────── */}
        {loading && (
          <div className="flex justify-center py-24">
            <LoadingSpinner label="Loading document and preview…" />
          </div>
        )}

        {/* ── Error State ─────────────────────────────────────────────── */}
        {!loading && error && (
          <div className="max-w-xl mx-auto py-12">
            <ErrorAlert
              message={
                error.is404
                  ? "Document not found"
                  : "Could not load document"
              }
              detail={error.message}
              onRetry={fetchDoc}
            />
          </div>
        )}

        {/* ── Split-Screen Content ────────────────────────────────────── */}
        {!loading && !error && document && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Interactive Document Preview (7 cols on desktop) */}
            <div className="lg:col-span-7 h-[750px] sticky top-4">
              <DocumentPreviewViewer document={document} />
            </div>

            {/* Right Column: Human-First Document Information (5 cols on desktop) */}
            <div className="lg:col-span-5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 h-auto lg:h-[750px] overflow-y-auto">
              <DocumentInformationPanel
                document={document}
                logs={document.logs}
                onDocumentUpdated={(updated) => setDocument(updated)}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function DocumentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center">
          <LoadingSpinner label="Loading document…" />
        </div>
      }
    >
      <DocumentDetailView params={params} />
    </Suspense>
  );
}
