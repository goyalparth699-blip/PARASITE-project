/**
 * PARASITE — Document Table Row
 * ================================
 * A single row in the documents library table.
 * Renders filename, type, size, status, and creation date.
 */

import Link from "next/link";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDate, formatFileSize, truncateFilename } from "@/lib/utils";
import type { Document } from "@/types";

interface DocumentRowProps {
  document: Document;
}

export function DocumentRow({ document: doc }: DocumentRowProps) {
  return (
    <tr className="group border-b border-white/[0.06] transition-colors hover:bg-white/[0.03]">
      {/* Filename */}
      <td className="py-3 pl-4 pr-3 sm:pl-6">
        <Link
          href={`/documents/${doc.id}`}
          className="block truncate text-sm font-medium text-white/80 group-hover:text-white transition-colors max-w-xs"
          title={doc.original_filename}
        >
          {truncateFilename(doc.original_filename)}
        </Link>
        <p className="text-xs text-white/30 font-mono mt-0.5">
          {doc.id.slice(0, 8)}…
        </p>
      </td>

      {/* Type */}
      <td className="px-3 py-3 text-sm text-white/40">
        {doc.document_type ?? <span className="text-white/20">—</span>}
      </td>

      {/* Size */}
      <td className="px-3 py-3 text-sm text-white/40 tabular-nums">
        {formatFileSize(doc.file_size_bytes)}
      </td>

      {/* Status */}
      <td className="px-3 py-3">
        <StatusBadge status={doc.status} />
      </td>

      {/* Created */}
      <td className="px-3 py-3 pr-4 text-sm text-white/30 sm:pr-6 tabular-nums">
        {formatDate(doc.created_at)}
      </td>
    </tr>
  );
}
