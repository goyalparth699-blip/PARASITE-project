/**
 * PARASITE — Scannable Document Card
 * ====================================
 * Visual card layout for the documents library:
 * - Format & Type badges
 * - Clean document title
 * - Concise factual summary snippet
 * - Key highlights (amount, date, vendor)
 * - Human status badge
 * - Entire card clickable to open Document Viewer
 */

"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { Download, ExternalLink, FileText } from "lucide-react";
import { formatDate, formatFileSize, truncateFilename } from "@/lib/utils";
import {
  getHumanDocumentType,
  getDocumentSummary,
  getHumanStatus,
} from "@/lib/document-presenter";
import { getDownloadUrl } from "@/lib/api";
import type { Document } from "@/types";

interface DocumentCardProps {
  document: Document;
}

function getFileFormat(doc: Document): string {
  if (doc.mime_type) {
    if (doc.mime_type.includes("pdf")) return "PDF";
    if (doc.mime_type.includes("word") || doc.mime_type.includes("docx")) return "DOCX";
    if (doc.mime_type.includes("image")) return "IMG";
    if (doc.mime_type.includes("text")) return "TXT";
  }
  const name = doc.stored_filename || doc.original_filename;
  const ext = name.split(".").pop()?.toUpperCase();
  return ext || "FILE";
}

export function DocumentCard({ document: doc }: DocumentCardProps) {
  const router = useRouter();

  const displayName = doc.stored_filename || doc.original_filename;
  const format = getFileFormat(doc);
  const typeInfo = getHumanDocumentType(doc.document_type);
  const summary = getDocumentSummary(doc);
  const statusInfo = getHumanStatus(doc.status, doc.error_detail);

  const fields = doc.extracted_metadata?.fields as Record<string, unknown> | undefined;
  const highlightValue =
    (fields?.total_amount && fields?.total_amount !== "0.00" && fields?.total_amount !== "UNKNOWN"
      ? `${fields.currency && fields.currency !== "UNKNOWN" ? fields.currency : ""}${fields.total_amount}`
      : null) ||
    (fields?.invoice_number && fields?.invoice_number !== "UNKNOWN"
      ? `#${fields.invoice_number}`
      : null);

  const handleCardClick = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("a, button")) return;
    router.push(`/documents/${doc.id}`);
  };

  return (
    <div
      onClick={handleCardClick}
      className="group cursor-pointer rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 transition-all hover:border-white/[0.15] hover:bg-white/[0.04] flex flex-col justify-between"
    >
      <div>
        {/* Top bar */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-mono font-medium text-white/60">
              {format}
            </span>
            <span className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${typeInfo.badgeColor}`}>
              {typeInfo.simpleName}
            </span>
          </div>
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${statusInfo.colorClass}`}>
            {statusInfo.badgeLabel}
          </span>
        </div>

        {/* Title & Summary */}
        <div className="mt-3">
          <h4
            className="text-sm font-semibold text-white/90 group-hover:text-indigo-300 transition-colors line-clamp-1"
            title={displayName}
          >
            {truncateFilename(displayName, 32)}
          </h4>
          <p className="mt-1 text-xs text-white/40 line-clamp-2 leading-relaxed">
            {summary}
          </p>
        </div>

        {/* Key Highlight if present */}
        {highlightValue && (
          <div className="mt-2.5 inline-block rounded bg-indigo-500/10 px-2 py-1 text-xs font-mono font-semibold text-indigo-300">
            {highlightValue}
          </div>
        )}
      </div>

      {/* Footer Details & Actions */}
      <div className="mt-4 border-t border-white/[0.06] pt-3">
        <div className="flex items-center justify-between text-[11px] text-white/40">
          <span>{formatFileSize(doc.file_size_bytes)}</span>
          <span>{formatDate(doc.created_at)}</span>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <Link
            href={`/documents/${doc.id}`}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] py-1.5 text-xs font-medium text-white/80 hover:bg-white/[0.08] hover:text-white transition-colors"
          >
            <ExternalLink className="h-3 w-3" />
            Open Viewer
          </Link>
          <a
            href={getDownloadUrl(doc.id)}
            download
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] p-1.5 text-xs text-white/60 hover:bg-white/[0.08] hover:text-white transition-colors"
            title="Download file"
          >
            <Download className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
