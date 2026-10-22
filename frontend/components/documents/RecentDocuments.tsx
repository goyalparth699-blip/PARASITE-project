/**
 * PARASITE — Recent Documents List
 * ==================================
 * Compact list of the most recently created document records.
 * Shows filename, status, and time since creation.
 * Displayed on the dashboard page.
 */

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { timeAgo, truncateFilename } from "@/lib/utils";
import type { Document } from "@/types";

interface RecentDocumentsProps {
  documents: Document[];
}

export function RecentDocuments({ documents }: RecentDocumentsProps) {
  if (documents.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-white/30">
        No documents yet. Use the API to create your first record.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-white/[0.06]" role="list">
      {documents.map((doc) => (
        <li key={doc.id}>
          <Link
            href={`/documents/${doc.id}`}
            className="group flex items-center gap-4 px-1 py-3 transition-colors hover:bg-white/[0.03] rounded-lg"
          >
            {/* Filename */}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white/80 group-hover:text-white transition-colors">
                {truncateFilename(doc.original_filename)}
              </p>
              <p className="text-xs text-white/30">
                {doc.document_type ?? "Unknown type"} ·{" "}
                {timeAgo(doc.created_at)}
              </p>
            </div>

            {/* Status */}
            <StatusBadge status={doc.status} />

            {/* Arrow hint */}
            <ArrowRight className="h-3.5 w-3.5 flex-shrink-0 text-white/20 group-hover:text-white/50 transition-colors" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
