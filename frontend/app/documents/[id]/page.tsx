/**
 * PARASITE — Document Detail Page (/documents/[id])
 * ====================================================
 * Shows all metadata for a single document record.
 * Fetches the record by ID from the API.
 * Handles 404, loading, and generic error states.
 */

"use client";

import { Suspense, use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, FileText, Calendar, HardDrive, Tag } from "lucide-react";

import { getDocument } from "@/lib/api";
import { TopBar } from "@/components/layout/TopBar";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import { formatDate, formatFileSize } from "@/lib/utils";
import { ApiError } from "@/lib/api";
import type { Document } from "@/types";

interface MetadataRowProps {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
}

function MetadataRow({ icon, label, value }: MetadataRowProps) {
  return (
    <div className="flex items-start gap-4 py-4 border-b border-white/[0.06] last:border-0">
      <div className="flex-shrink-0 mt-0.5 text-white/30">{icon}</div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium uppercase tracking-wider text-white/30">
          {label}
        </p>
        <div className="mt-1 text-sm text-white/80">{value}</div>
      </div>
    </div>
  );
}

function DocumentDetailView({ id }: { id: string }) {
  const [document, setDocument] = useState<Document | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; is404: boolean } | null>(null);

  useEffect(() => {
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
  }, [id]);

  return (
    <div className="flex flex-col">
      <TopBar
        title="Document Detail"
        subtitle={document?.original_filename ?? id}
      />

      <div className="flex-1 p-6 max-w-2xl space-y-6">
        {/* Back link */}
        <Link
          href="/documents"
          className="inline-flex items-center gap-2 text-sm text-white/40 hover:text-white/70 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 rounded"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Documents
        </Link>

        {/* Loading */}
        {loading && (
          <div className="flex justify-center py-16">
            <LoadingSpinner label="Loading document…" />
          </div>
        )}

        {/* Error */}
        {!loading && error && (
          <div className="space-y-4">
            <ErrorAlert
              message={
                error.is404
                  ? "Document not found"
                  : "Failed to load document"
              }
              detail={error.message}
            />
            {error.is404 && (
              <p className="text-sm text-white/30">
                The document with ID{" "}
                <code className="font-mono text-white/50">{id}</code> does not
                exist in the database.
              </p>
            )}
          </div>
        )}

        {/* Document details */}
        {!loading && !error && document && (
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] overflow-hidden">
            {/* Header */}
            <div className="border-b border-white/[0.08] p-5">
              <div className="flex items-start gap-4">
                <div className="rounded-lg bg-indigo-600/20 p-3">
                  <FileText className="h-6 w-6 text-indigo-400" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-base font-semibold text-white break-all">
                    {document.original_filename}
                  </h2>
                  <p className="mt-1 text-xs text-white/30 font-mono">
                    ID: {document.id}
                  </p>
                </div>
                <StatusBadge status={document.status} />
              </div>
            </div>

            {/* Metadata */}
            <div className="px-5">
              <MetadataRow
                icon={<Tag className="h-4 w-4" />}
                label="Document Type"
                value={
                  document.document_type ?? (
                    <span className="text-white/30 italic">Not specified</span>
                  )
                }
              />
              <MetadataRow
                icon={<HardDrive className="h-4 w-4" />}
                label="File Size"
                value={formatFileSize(document.file_size_bytes)}
              />
              <MetadataRow
                icon={<Calendar className="h-4 w-4" />}
                label="Created"
                value={formatDate(document.created_at)}
              />
              <MetadataRow
                icon={<Calendar className="h-4 w-4" />}
                label="Last Updated"
                value={formatDate(document.updated_at)}
              />
              {document.error_detail && (
                <MetadataRow
                  icon={<span className="text-red-400">⚠</span>}
                  label="Error Detail"
                  value={
                    <span className="text-red-400">{document.error_detail}</span>
                  }
                />
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function DetailContainer({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <DocumentDetailView id={id} />;
}

export default function DocumentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-24">
          <LoadingSpinner label="Loading document details…" />
        </div>
      }
    >
      <DetailContainer params={params} />
    </Suspense>
  );
}
