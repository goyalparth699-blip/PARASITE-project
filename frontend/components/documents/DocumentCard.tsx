/**
 * PARASITE — Document Card Component
 * ====================================
 * A modular card view for individual documents in grid mode.
 */

import Link from "next/link";
import { Download, ExternalLink, FileText, Sparkles } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDate, formatFileSize, truncateFilename } from "@/lib/utils";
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
  const displayName = doc.stored_filename || doc.original_filename;
  const format = getFileFormat(doc);
  const confidence =
    doc.confidence_score != null ? Math.round(doc.confidence_score * 100) : null;

  return (
    <div className="group rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 transition-all hover:border-white/[0.15] hover:bg-white/[0.04] flex flex-col justify-between">
      <div>
        {/* Top bar in card */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-white/60">
              {format}
            </span>
            {doc.document_type && (
              <span className="inline-flex items-center rounded-md bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-300 ring-1 ring-inset ring-indigo-500/20">
                {doc.document_type}
              </span>
            )}
          </div>
          <StatusBadge status={doc.status} />
        </div>

        {/* Title & Preview */}
        <div className="mt-3">
          <Link
            href={`/documents/${doc.id}`}
            className="block text-sm font-medium text-white/90 group-hover:text-indigo-300 transition-colors line-clamp-1"
            title={displayName}
          >
            {truncateFilename(displayName, 32)}
          </Link>
          <p className="mt-1 text-xs text-white/30 font-mono">
            ID: {doc.id.slice(0, 8)}…
          </p>
        </div>
      </div>

      {/* Footer details */}
      <div className="mt-4 border-t border-white/[0.06] pt-3">
        <div className="flex items-center justify-between text-xs text-white/40">
          <span>{formatFileSize(doc.file_size_bytes)}</span>
          {confidence != null && (
            <div className="flex items-center gap-1 text-cyan-400">
              <Sparkles className="h-3 w-3" />
              <span className="font-medium">{confidence}%</span>
            </div>
          )}
          <span>{formatDate(doc.created_at)}</span>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <Link
            href={`/documents/${doc.id}`}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] py-1.5 text-xs font-medium text-white/80 hover:bg-white/[0.08] hover:text-white transition-colors"
          >
            <ExternalLink className="h-3 w-3" />
            Inspect
          </Link>
          <a
            href={getDownloadUrl(doc.id)}
            download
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
