/**
 * PARASITE — Document Table Row
 * ================================
 * A single row in the documents library table.
 * Renders clean human-readable filename, type, format badge, size, status,
 * AI confidence, creation date, and quick action links.
 */

import Link from "next/link";
import { Download, ExternalLink, FileText, Sparkles } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDate, formatFileSize, truncateFilename } from "@/lib/utils";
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
  // Use clean stored filename if available, otherwise original filename
  const displayName = doc.stored_filename || doc.original_filename;
  const format = getFileFormat(doc);
  const confidence =
    doc.confidence_score != null ? Math.round(doc.confidence_score * 100) : null;

  return (
    <tr className="group border-b border-white/[0.06] transition-colors hover:bg-white/[0.03]">
      {/* Filename & Identity */}
      <td className="py-3 pl-4 pr-3 sm:pl-6 max-w-xs">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-white/[0.05] border border-white/[0.08] text-white/50 group-hover:text-indigo-400 group-hover:border-indigo-500/30 transition-colors">
            <FileText className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <Link
              href={`/documents/${doc.id}`}
              className="block truncate text-sm font-medium text-white/90 group-hover:text-indigo-300 transition-colors"
              title={displayName}
            >
              {truncateFilename(displayName, 38)}
            </Link>
            <div className="flex items-center gap-2 text-xs text-white/30 font-mono mt-0.5">
              <span>{doc.id.slice(0, 8)}</span>
              {doc.stored_filename && doc.original_filename !== doc.stored_filename && (
                <span className="truncate max-w-[150px] text-white/20" title={`Original: ${doc.original_filename}`}>
                  · {doc.original_filename}
                </span>
              )}
            </div>
          </div>
        </div>
      </td>

      {/* Category / Type */}
      <td className="px-3 py-3 text-sm">
        {doc.document_type ? (
          <span className="inline-flex items-center rounded-md bg-indigo-500/10 px-2 py-0.5 text-xs font-medium text-indigo-300 ring-1 ring-inset ring-indigo-500/20">
            {doc.document_type}
          </span>
        ) : (
          <span className="text-white/20">—</span>
        )}
      </td>

      {/* File Format */}
      <td className="px-3 py-3 text-sm">
        <span className="inline-flex items-center rounded bg-white/[0.06] px-1.5 py-0.5 text-[11px] font-semibold tracking-wider text-white/50">
          {format}
        </span>
      </td>

      {/* Size */}
      <td className="px-3 py-3 text-xs text-white/40 tabular-nums">
        {formatFileSize(doc.file_size_bytes)}
      </td>

      {/* Status */}
      <td className="px-3 py-3">
        <StatusBadge status={doc.status} />
      </td>

      {/* AI Confidence */}
      <td className="px-3 py-3 text-xs tabular-nums">
        {confidence != null ? (
          <div className="flex items-center gap-1.5" title={`Model Confidence: ${confidence}%`}>
            <Sparkles className="h-3 w-3 text-cyan-400" />
            <span
              className={
                confidence >= 80
                  ? "text-emerald-400 font-medium"
                  : confidence >= 60
                  ? "text-amber-400 font-medium"
                  : "text-red-400 font-medium"
              }
            >
              {confidence}%
            </span>
          </div>
        ) : (
          <span className="text-white/20">—</span>
        )}
      </td>

      {/* Created */}
      <td className="px-3 py-3 text-xs text-white/30 tabular-nums">
        {formatDate(doc.created_at)}
      </td>

      {/* Actions */}
      <td className="px-3 py-3 pr-4 text-right text-xs sm:pr-6">
        <div className="flex items-center justify-end gap-1 opacity-60 group-hover:opacity-100 transition-opacity">
          <Link
            href={`/documents/${doc.id}`}
            className="rounded p-1.5 text-white/50 hover:bg-white/[0.08] hover:text-white transition-colors"
            title="Inspect Details"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <a
            href={getDownloadUrl(doc.id)}
            download
            className="rounded p-1.5 text-white/50 hover:bg-white/[0.08] hover:text-white transition-colors"
            title="Download Stored File"
          >
            <Download className="h-3.5 w-3.5" />
          </a>
        </div>
      </td>
    </tr>
  );
}
