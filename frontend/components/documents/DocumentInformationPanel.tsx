/**
 * PARASITE — Human-First Document Information Panel
 * ==================================================
 * Right-hand / lower details panel for the Document Viewer.
 *
 * Implements:
 * - WHAT IS THIS? (Friendly document classification & explanation)
 * - STATUS & ACTION (Approve review_required / Retry failed)
 * - ABOUT THIS DOCUMENT / SUMMARY (Concise factual summary)
 * - WHAT DOES IT CONTAIN? (Detected components)
 * - IMPORTANT INFORMATION (Key extracted fields)
 * - EXTRACTED TEXT (Readable, collapsible with copy button)
 * - PROCESSING HISTORY (Visual timeline)
 * - TECHNICAL DETAILS (Collapsible advanced metadata)
 */

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Check,
  Copy,
  ChevronDown,
  ChevronUp,
  FileText,
  Clock,
  Sparkles,
  Tag,
  Folder,
  ShieldCheck,
  Cpu,
  Hash,
  HardDrive,
  Info,
  Calendar,
  Link2,
} from "lucide-react";

import {
  getHumanDocumentType,
  getDocumentSummary,
  getWhatItContains,
  getKeyInformation,
  getHumanStatus,
  getProcessingTimeline,
} from "@/lib/document-presenter";
import {
  approveDocument,
  retryDocument,
  getDocumentRelationships,
  ApiError,
} from "@/lib/api";
import { formatFileSize, formatDate } from "@/lib/utils";
import type { Document, DocumentRelationship, ProcessingLog } from "@/types";

interface DocumentInformationPanelProps {
  document: Document;
  logs?: ProcessingLog[];
  onDocumentUpdated?: (updated: Document) => void;
}

export function DocumentInformationPanel({
  document: doc,
  logs = [],
  onDocumentUpdated,
}: DocumentInformationPanelProps) {
  const [activeTab, setActiveTab] = useState<"overview" | "text" | "history">("overview");
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [relationships, setRelationships] = useState<DocumentRelationship[]>([]);

  useEffect(() => {
    let active = true;
    getDocumentRelationships(doc.id)
      .then((rels) => {
        if (active) setRelationships(rels);
      })
      .catch(() => {
        if (active) setRelationships([]);
      });
    return () => {
      active = false;
    };
  }, [doc.id]);

  const typeInfo = getHumanDocumentType(doc.document_type);
  const summary = getDocumentSummary(doc);
  const containsList = getWhatItContains(doc);
  const keyInfo = getKeyInformation(doc);
  const statusInfo = getHumanStatus(doc.status, doc.error_detail);
  const timeline = getProcessingTimeline(doc, logs);

  const handleCopyHash = () => {
    if (doc.sha256_hash) {
      navigator.clipboard.writeText(doc.sha256_hash);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 2000);
    }
  };

  const handleCopyText = () => {
    if (doc.extracted_text) {
      navigator.clipboard.writeText(doc.extracted_text);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2000);
    }
  };

  const handleApprove = async () => {
    setActionLoading(true);
    setActionMessage(null);
    try {
      const updated = await approveDocument(doc.id);
      setActionMessage("Document successfully approved and marked as processed.");
      if (onDocumentUpdated) onDocumentUpdated(updated);
    } catch (err) {
      setActionMessage(
        err instanceof Error ? err.message : "Failed to approve document."
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleRetry = async () => {
    setActionLoading(true);
    setActionMessage(null);
    try {
      const updated = await retryDocument(doc.id);
      setActionMessage("Re-processing completed successfully.");
      if (onDocumentUpdated) onDocumentUpdated(updated);
    } catch (err) {
      setActionMessage(
        err instanceof Error ? err.message : "Failed to re-process document."
      );
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="flex h-full flex-col space-y-4">
      {/* ── Tabs Header ─────────────────────────────────────────────── */}
      <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
        <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.02] p-1">
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === "overview"
                ? "bg-indigo-600 text-white"
                : "text-white/60 hover:text-white"
            }`}
          >
            Overview
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("text")}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === "text"
                ? "bg-indigo-600 text-white"
                : "text-white/60 hover:text-white"
            }`}
          >
            Extracted Text
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === "history"
                ? "bg-indigo-600 text-white"
                : "text-white/60 hover:text-white"
            }`}
          >
            Processing History ({timeline.length})
          </button>
        </div>
      </div>

      {/* Action Notification Message */}
      {actionMessage && (
        <div className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 p-3 text-xs text-indigo-200 flex items-center justify-between">
          <span>{actionMessage}</span>
          <button
            onClick={() => setActionMessage(null)}
            className="text-white/40 hover:text-white"
          >
            ×
          </button>
        </div>
      )}

      {/* ── TAB 1: OVERVIEW ─────────────────────────────────────────── */}
      {activeTab === "overview" && (
        <div className="space-y-4 overflow-y-auto pr-1">
          {/* Status Banner with Action Call */}
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className={`inline-block h-2 w-2 rounded-full ${statusInfo.dotClass}`} />
                  <span className="text-xs font-semibold uppercase tracking-wider text-white/50">
                    Processing Status
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusInfo.colorClass}`}>
                    {statusInfo.badgeLabel}
                  </span>
                </div>
                <p className="text-xs text-white/70 leading-relaxed pt-0.5">
                  {statusInfo.explanation}
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 shrink-0">
                {statusInfo.actionRequired === "review" && (
                  <button
                    type="button"
                    onClick={handleApprove}
                    disabled={actionLoading}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-500 transition-colors disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Approve Document
                  </button>
                )}

                {(statusInfo.actionRequired === "retry" || doc.status === "failed") && (
                  <button
                    type="button"
                    onClick={handleRetry}
                    disabled={actionLoading}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500 transition-colors disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Retry Processing
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Section: WHAT IS THIS? */}
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-indigo-400">
              <Tag className="h-3.5 w-3.5" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white/40">
                What is this?
              </h3>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <span className="text-base font-bold text-white">
                {typeInfo.label}
              </span>
              <span className={`rounded px-2 py-0.5 text-xs font-medium ${typeInfo.badgeColor}`}>
                {typeInfo.simpleName}
              </span>
            </div>
            <p className="text-xs text-white/50 leading-relaxed">
              {typeInfo.description}
            </p>
          </div>

          {/* Section: ABOUT THIS DOCUMENT / SUMMARY */}
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-cyan-400">
              <Sparkles className="h-3.5 w-3.5" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white/40">
                About this Document
              </h3>
            </div>
            <p className="text-xs text-white/80 leading-relaxed font-sans pt-1">
              {summary}
            </p>
          </div>

          {/* Section: IMPORTANT INFORMATION */}
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-400">
                <Info className="h-3.5 w-3.5" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-white/40">
                  Important Information
                </h3>
              </div>
              <span className="text-[11px] text-white/30">
                {keyInfo.length} key field{keyInfo.length !== 1 ? "s" : ""} detected
              </span>
            </div>

            {keyInfo.length === 0 ? (
              <p className="text-xs text-white/40 py-2">
                No specific key-value fields could be reliably structured from this document.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {keyInfo.map((field, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-white/[0.04] bg-white/[0.01] p-2.5"
                  >
                    <p className="text-[10px] font-medium uppercase tracking-wider text-white/40">
                      {field.label}
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-white/90 break-words">
                      {field.value}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section: WHAT DOES IT CONTAIN? */}
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white/40">
              What Does It Contain?
            </h3>
            <ul className="space-y-1.5 text-xs text-white/70">
              {containsList.map((item, idx) => (
                <li key={idx} className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Section: RELATED DOCUMENTS */}
          {relationships.length > 0 && (
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-indigo-400">
                <Link2 className="h-3.5 w-3.5" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-white/40">
                  Related Documents ({relationships.length})
                </h3>
              </div>
              <div className="space-y-1.5">
                {relationships.map((rel) =>
                  rel.related_document ? (
                    <Link
                      key={rel.id}
                      href={`/documents/${rel.related_document.id}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-xs transition-colors hover:border-indigo-500/40 hover:bg-white/[0.05]"
                    >
                      <span className="truncate font-medium text-white/85">
                        {rel.related_document.original_filename}
                      </span>
                      <span className="shrink-0 rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-medium text-indigo-300">
                        {rel.relationship_type.replace(/_/g, " ")}
                      </span>
                    </Link>
                  ) : null
                )}
              </div>
            </div>
          )}

          {/* Section: TECHNICAL DETAILS (Collapsible) */}
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.01]">
            <button
              type="button"
              onClick={() => setShowTechnicalDetails(!showTechnicalDetails)}
              className="flex w-full items-center justify-between p-4 text-xs font-medium text-white/50 hover:text-white/80 transition-colors"
            >
              <span className="flex items-center gap-2">
                <HardDrive className="h-3.5 w-3.5 text-white/40" />
                Technical & Storage Details
              </span>
              {showTechnicalDetails ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>

            {showTechnicalDetails && (
              <div className="border-t border-white/[0.06] p-4 space-y-2.5 text-xs font-mono">
                <div className="flex items-center justify-between">
                  <span className="text-white/40 font-sans">Document ID:</span>
                  <span className="text-white/70">{doc.id}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-white/40 font-sans">File Size:</span>
                  <span className="text-white/70">
                    {formatFileSize(doc.file_size_bytes)} ({doc.file_size_bytes} bytes)
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-white/40 font-sans">File Format:</span>
                  <span className="text-white/70">{doc.mime_type || "unknown"}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-white/40 font-sans">Stored Path:</span>
                  <span className="text-indigo-300 truncate max-w-xs" title={doc.file_path || ""}>
                    {doc.file_path || "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-white/40 font-sans">SHA-256 Fingerprint:</span>
                  <div className="flex items-center gap-1.5 text-white/70">
                    <span>{doc.sha256_hash ? `${doc.sha256_hash.slice(0, 16)}…` : "—"}</span>
                    {doc.sha256_hash && (
                      <button
                        type="button"
                        onClick={handleCopyHash}
                        className="p-1 hover:text-white text-white/40"
                        title="Copy full hash"
                      >
                        {copiedHash ? (
                          <Check className="h-3 w-3 text-emerald-400" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-white/40 font-sans">Ingested On:</span>
                  <span className="text-white/70">{formatDate(doc.created_at)}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 2: EXTRACTED TEXT ───────────────────────────────────── */}
      {activeTab === "text" && (
        <div className="flex-1 flex flex-col space-y-3 overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs text-white/40">
              {doc.extracted_text
                ? `${doc.extracted_text.length} characters extracted`
                : "No text available"}
            </span>
            {doc.extracted_text && (
              <button
                type="button"
                onClick={handleCopyText}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-xs text-white/70 hover:bg-white/[0.06] hover:text-white transition-colors"
              >
                {copiedText ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Text</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div className="flex-1 rounded-xl border border-white/[0.08] bg-[#0d0e15] p-4 overflow-y-auto max-h-[550px]">
            {doc.extracted_text ? (
              <pre className="font-mono text-xs leading-relaxed text-white/80 whitespace-pre-wrap break-words">
                {doc.extracted_text}
              </pre>
            ) : (
              <div className="flex flex-col items-center justify-center py-16 text-center text-xs text-white/40">
                <FileText className="h-8 w-8 text-white/20 mb-2" />
                <p>No textual content could be extracted from this document.</p>
                <p className="mt-1 text-white/30 text-[11px]">
                  Scanned images may require Tesseract OCR processing.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 3: PROCESSING HISTORY ───────────────────────────────── */}
      {activeTab === "history" && (
        <div className="space-y-3 overflow-y-auto max-h-[550px] pr-1">
          <div className="space-y-3">
            {timeline.map((step, idx) => (
              <div
                key={idx}
                className="relative flex items-start gap-3 rounded-lg border border-white/[0.04] bg-white/[0.01] p-3"
              >
                <div
                  className={`mt-0.5 rounded-full p-1 shrink-0 ${
                    step.status === "completed"
                      ? "bg-emerald-500/20 text-emerald-400"
                      : step.status === "failed"
                      ? "bg-red-500/20 text-red-400"
                      : step.status === "warning"
                      ? "bg-amber-500/20 text-amber-400"
                      : "bg-white/10 text-white/40"
                  }`}
                >
                  <Check className="h-3 w-3" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-white">
                      {step.title}
                    </h4>
                    {step.time && (
                      <span className="text-[10px] text-white/30 font-mono">
                        {step.time}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-white/50 mt-0.5 break-words">
                    {step.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
