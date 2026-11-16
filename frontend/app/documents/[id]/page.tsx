/**
 * PARASITE — Document Detail Page (/documents/[id])
 * ====================================================
 * Shows all metadata, physical storage details, processing audit logs,
 * extracted text, and AI-structured metadata for a single document record.
 */

"use client";

import { Suspense, use, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  FileText,
  Calendar,
  HardDrive,
  Tag,
  Download,
  Hash,
  Folder,
  Activity,
  Bot,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
} from "lucide-react";

import { getDocument, getDownloadUrl, ApiError } from "@/lib/api";
import { TopBar } from "@/components/layout/TopBar";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import { formatDate, formatFileSize } from "@/lib/utils";
import type { Document } from "@/types";

interface MetadataRowProps {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
}

function MetadataRow({ icon, label, value }: MetadataRowProps) {
  return (
    <div className="flex items-start gap-4 py-3.5 border-b border-white/[0.06] last:border-0">
      <div className="flex-shrink-0 mt-0.5 text-white/30">{icon}</div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium uppercase tracking-wider text-white/30">
          {label}
        </p>
        <div className="mt-1 text-sm text-white/80 break-all">{value}</div>
      </div>
    </div>
  );
}

function DocumentDetailView({ id }: { id: string }) {
  const [document, setDocument] = useState<Document | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; is404: boolean } | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);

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

  const copyHash = () => {
    if (document?.sha256_hash) {
      navigator.clipboard.writeText(document.sha256_hash);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 2000);
    }
  };

  return (
    <div className="flex flex-col">
      <TopBar
        title="Document Detail"
        subtitle={document?.original_filename ?? id}
      />

      <div className="flex-1 p-6 max-w-5xl space-y-6">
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
          <div className="space-y-6">
            {/* Header Card */}
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="rounded-lg bg-indigo-600/20 p-3 shrink-0">
                    <FileText className="h-6 w-6 text-indigo-400" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold text-white break-all">
                      {document.original_filename}
                    </h2>
                    <p className="mt-1 text-xs text-white/40 font-mono">
                      UUID: {document.id}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <StatusBadge status={document.status} />
                  {document.file_path && (
                    <a
                      href={getDownloadUrl(document.id)}
                      download={document.original_filename}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-white/80 hover:bg-white/[0.1] hover:text-white transition-colors"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Grid: Metadata & Physical Storage */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Metadata Card */}
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5">
                <h3 className="text-sm font-semibold text-white/90 mb-3 flex items-center gap-2">
                  <Tag className="h-4 w-4 text-indigo-400" />
                  Document Attributes
                </h3>
                <div className="divide-y divide-white/[0.06]">
                  <MetadataRow
                    icon={<Tag className="h-4 w-4" />}
                    label="Document Type / Category"
                    value={
                      document.document_type ? (
                        <span className="font-medium text-indigo-300">
                          {document.document_type}
                        </span>
                      ) : (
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
                    icon={<FileText className="h-4 w-4" />}
                    label="MIME Type"
                    value={document.mime_type ?? "application/octet-stream"}
                  />
                  <MetadataRow
                    icon={<Calendar className="h-4 w-4" />}
                    label="Created At"
                    value={formatDate(document.created_at)}
                  />
                  <MetadataRow
                    icon={<Calendar className="h-4 w-4" />}
                    label="Last Updated"
                    value={formatDate(document.updated_at)}
                  />
                  {document.error_detail && (
                    <MetadataRow
                      icon={<AlertCircle className="h-4 w-4 text-red-400" />}
                      label="Error Detail"
                      value={
                        <span className="text-red-400">{document.error_detail}</span>
                      }
                    />
                  )}
                </div>
              </div>

              {/* Physical Storage & Integrity */}
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5">
                <h3 className="text-sm font-semibold text-white/90 mb-3 flex items-center gap-2">
                  <Folder className="h-4 w-4 text-emerald-400" />
                  Storage & Cryptographic Integrity
                </h3>
                <div className="divide-y divide-white/[0.06]">
                  <MetadataRow
                    icon={<Folder className="h-4 w-4" />}
                    label="Stored File Path"
                    value={
                      document.file_path ? (
                        <span className="font-mono text-xs text-white/70">
                          {document.file_path}
                        </span>
                      ) : (
                        <span className="text-white/30 italic">No stored file</span>
                      )
                    }
                  />
                  <MetadataRow
                    icon={<FileText className="h-4 w-4" />}
                    label="Deterministic Filename"
                    value={
                      document.stored_filename ? (
                        <span className="font-mono text-xs text-white/70">
                          {document.stored_filename}
                        </span>
                      ) : (
                        <span className="text-white/30 italic">—</span>
                      )
                    }
                  />
                  <MetadataRow
                    icon={<Hash className="h-4 w-4" />}
                    label="SHA-256 Checksum"
                    value={
                      document.sha256_hash ? (
                        <div className="flex items-center justify-between gap-2 bg-black/40 p-2 rounded-lg border border-white/[0.05]">
                          <span className="font-mono text-xs text-white/70 truncate">
                            {document.sha256_hash}
                          </span>
                          <button
                            type="button"
                            onClick={copyHash}
                            className="p-1 hover:text-white text-white/40 transition-colors"
                            title="Copy SHA-256"
                          >
                            {copiedHash ? (
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      ) : (
                        <span className="text-white/30 italic">Not computed</span>
                      )
                    }
                  />
                  <MetadataRow
                    icon={<Bot className="h-4 w-4" />}
                    label="AI Confidence Score"
                    value={
                      document.confidence_score != null ? (
                        <div className="flex items-center gap-2">
                          <div className="w-24 bg-white/[0.08] rounded-full h-2 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                document.confidence_score >= 0.8
                                  ? "bg-emerald-400"
                                  : document.confidence_score >= 0.6
                                  ? "bg-amber-400"
                                  : "bg-red-400"
                              }`}
                              style={{ width: `${Math.round(document.confidence_score * 100)}%` }}
                            />
                          </div>
                          <span className="font-mono text-xs text-white/80">
                            {(document.confidence_score * 100).toFixed(0)}%
                          </span>
                        </div>
                      ) : (
                        <span className="text-white/30 italic">Not evaluated</span>
                      )
                    }
                  />
                </div>
              </div>
            </div>

            {/* Phase 3: AI Extracted Fields & Extracted Text */}
            {(document.extracted_metadata || document.extracted_text) && (
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 space-y-4">
                <h3 className="text-sm font-semibold text-white/90 flex items-center gap-2">
                  <Bot className="h-4 w-4 text-indigo-400" />
                  Intelligent Extraction & Content
                </h3>

                {document.extracted_metadata && Object.keys(document.extracted_metadata).length > 0 && (
                  <div>
                    <h4 className="text-xs font-medium uppercase tracking-wider text-white/40 mb-2">
                      Structured Fields (Validated JSON)
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {Object.entries(document.extracted_metadata).map(([key, val]) => (
                        <div
                          key={key}
                          className="rounded-lg border border-white/[0.06] bg-black/30 p-3"
                        >
                          <p className="text-[11px] font-medium uppercase text-white/40">
                            {key.replace(/_/g, " ")}
                          </p>
                          <p className="text-sm font-mono text-indigo-300 mt-1 break-words">
                            {typeof val === "object" ? JSON.stringify(val) : String(val)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {document.extracted_text && (
                  <div>
                    <h4 className="text-xs font-medium uppercase tracking-wider text-white/40 mb-2">
                      Extracted Text
                    </h4>
                    <pre className="max-h-60 overflow-y-auto rounded-lg border border-white/[0.06] bg-black/40 p-3 font-mono text-xs text-white/70 whitespace-pre-wrap">
                      {document.extracted_text}
                    </pre>
                  </div>
                )}
              </div>
            )}

            {/* Processing History Audit Trail */}
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5">
              <h3 className="text-sm font-semibold text-white/90 mb-4 flex items-center gap-2">
                <Activity className="h-4 w-4 text-indigo-400" />
                Processing Audit Trail ({document.logs?.length ?? 0} events)
              </h3>

              {!document.logs || document.logs.length === 0 ? (
                <p className="text-xs text-white/30 italic">
                  No processing logs recorded yet.
                </p>
              ) : (
                <div className="relative pl-6 space-y-4 border-l border-white/[0.1] ml-2">
                  {document.logs.map((log) => (
                    <div key={log.id} className="relative group">
                      {/* Timeline dot */}
                      <div
                        className={`absolute -left-[31px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-[#121215] ${
                          log.status === "failed" || log.status === "error"
                            ? "bg-red-400"
                            : log.status === "duplicate"
                            ? "bg-purple-400"
                            : log.status === "review_required"
                            ? "bg-amber-400"
                            : "bg-emerald-400"
                        }`}
                      />
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold uppercase tracking-wider text-white/80">
                            {log.stage}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono uppercase ${
                              log.status === "failed" || log.status === "error"
                                ? "bg-red-500/20 text-red-300"
                                : log.status === "duplicate"
                                ? "bg-purple-500/20 text-purple-300"
                                : log.status === "review_required"
                                ? "bg-amber-500/20 text-amber-300"
                                : "bg-emerald-500/20 text-emerald-300"
                            }`}
                          >
                            {log.status}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono text-white/30">
                          {formatDate(log.created_at)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-white/60">
                        {log.message}
                      </p>
                    </div>
                  ))}
                </div>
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
