/**
 * PARASITE — Status Badge Component
 * ===================================
 * A small inline badge showing document processing status.
 * Colors are defined in lib/utils.ts via STATUS_CONFIG.
 */

import { STATUS_CONFIG } from "@/lib/utils";
import type { DocumentStatus } from "@/types";

interface StatusBadgeProps {
  status: DocumentStatus;
  className?: string;
}

export function StatusBadge({ status, className = "" }: StatusBadgeProps) {
  const config = STATUS_CONFIG[status] ?? STATUS_CONFIG.pending;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${config.className} ${className}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${config.dotClassName}`}
        aria-hidden="true"
      />
      {config.label}
    </span>
  );
}
