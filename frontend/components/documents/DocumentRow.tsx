/**
 * PARASITE — Scannable Document Table Row
 * =========================================
 * Human-first, scannable table row for the documents library:
 * - Document icon & clean filename
 * - Short factual description / summary snippet
 * - Document type badge
 * - Status badge (in human terms)
 * - Key extracted values highlight (e.g. ₹45,000, INV1024)
 * - Ingestion date
 * - Clicking anywhere navigates directly to the Document Viewer
 */

"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { Download, ExternalLink, FileText, Sparkles, Tag } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDate, formatFileSize, truncateFilename } from "@/lib/utils";
import {
  getHumanDocumentType,
  getDocumentSummary,
  getHumanStatus,
} from "@/lib/document-presenter";
import { getDownloadUrl } from "@/lib/api";
import type { Document } from "@/types";

interface DocumentRowProps {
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

export function DocumentRow({ document: doc }: DocumentRowProps) {
  const router = useRouter();

  const displayName = doc.stored_filename || doc.original_filename;
  const format = getFileFormat(doc);
  const typeInfo = getHumanDocumentType(doc.document_type);
  const summary = getDocumentSummary(doc);
  const statusInfo = getHumanStatus(doc.status, doc.error_detail);

  // Extract primary key field highlight (e.g. amount or reference ID)
  const fields = doc.extracted_metadata?.fields as Record<string, unknown> | undefined;
  const highlightValue =
    (fields?.total_amount && fields?.total_amount !== "0.00" && fields?.total_amount !== "UNKNOWN"
      ? `${fields.currency && fields.currency !== "UNKNOWN" ? fields.currency : ""}${fields.total_amount}`
      : null) ||
    (fields?.invoice_number && fields?.invoice_number !== "UNKNOWN"
      ? `#${fields.invoice_number}`
      : null) ||
    (fields?.recipient_name && fields?.recipient_name !== "UNKNOWN"
      ? String(fields.recipient_name)
      : null);

  const handleRowClick = (e: React.MouseEvent) => {
    // Avoid double navigation if user clicked a button or anchor
    if ((e.target as HTMLElement).closest("a, button")) return;
    router.push(`/documents/${doc.id}`);
  };

  return (
    <tr
      onClick={handleRowClick}
      className="group cursor-pointer border-b border-white/[0.06] transition-colors hover:bg-white/[0.03]"
    >
      {/* ── Document Name & Short Description ───────────────────────── */}
      <td className="py-3.5 pl-4 pr-3 sm:pl-6 max-w-sm">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-white/[0.05] border border-white/[0.08] text-white/50 group-hover:text-indigo-400 group-hover:border-indigo-500/30 transition-colors">
            <FileText className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <Link
              href={`/documents/${doc.id}`}
              className="block truncate text-sm font-semibold text-white/90 group-hover:text-indigo-300 transition-colors"
              title={displayName}
            >
              {truncateFilename(displayName, 36)}
            </Link>
            <p className="mt-0.5 text-xs text-white/40 line-clamp-1 leading-snug">
              {summary}
            </p>
          </div>
        </div>
      </td>

      {/* ── Document Type Badge ─────────────────────────────────────── */}
      <td className="px-3 py-3.5 text-xs whitespace-nowrap">
        <span className={`inline-flex items-center rounded-md px-2 py-0.5 font-medium ${typeInfo.badgeColor}`}>
          {typeInfo.simpleName}
        </span>
      </td>

      {/* ── Key Highlight (e.g. Amount or Reference) ───────────────── */}
      <td className="px-3 py-3.5 text-xs whitespace-nowrap">
        {highlightValue ? (
          <span className="font-semibold text-white/80 font-mono">
            {highlightValue}
          </span>
        ) : (
          <span className="text-white/20">—</span>
        )}
      </td>

      {/* ── Status Badge ────────────────────────────────────────────── */}
      <td className="px-3 py-3.5 whitespace-nowrap">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${statusInfo.colorClass}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${statusInfo.dotClass}`} />
          {statusInfo.badgeLabel}
        </span>
      </td>

      {/* ── Format & Size ───────────────────────────────────────────── */}
      <td className="px-3 py-3.5 text-xs text-white/40 whitespace-nowrap tabular-nums">
        <span className="mr-1.5 rounded bg-white/[0.05] px-1.5 py-0.5 text-[10px] font-mono text-white/60">
          {format}
        </span>
        {formatFileSize(doc.file_size_bytes)}
      </td>

      {/* ── Date Ingested ───────────────────────────────────────────── */}
      <td className="px-3 py-3.5 text-xs text-white/40 whitespace-nowrap tabular-nums">
        {formatDate(doc.created_at)}
      </td>

      {/* ── Quick Actions ───────────────────────────────────────────── */}
      <td className="px-3 py-3.5 pr-4 text-right text-xs sm:pr-6 whitespace-nowrap">
        <div className="flex items-center justify-end gap-1.5 opacity-60 group-hover:opacity-100 transition-opacity">
          <Link
            href={`/documents/${doc.id}`}
            className="rounded p-1.5 text-white/50 hover:bg-white/[0.08] hover:text-white transition-colors"
            title="Open Document Viewer"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <a
            href={getDownloadUrl(doc.id)}
            download
            onClick={(e) => e.stopPropagation()}
            className="rounded p-1.5 text-white/50 hover:bg-white/[0.08] hover:text-white transition-colors"
            title="Download file"
          >
            <Download className="h-3.5 w-3.5" />
          </a>
        </div>
      </td>
    </tr>
  );
}
