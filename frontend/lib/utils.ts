/**
 * PARASITE — Utility helpers
 * ==========================
 * Small pure functions used across multiple components.
 */

import type { DocumentStatus } from "@/types";

// ── Formatting ───────────────────────────────────────────────────────────────

/**
 * Format a file size in bytes into a human-readable string.
 * Returns "—" when size is null or undefined.
 */
export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes == null) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

/**
 * Format an ISO 8601 timestamp into a locale-friendly date/time string.
 */
export function formatDate(isoString: string): string {
  const date = new Date(isoString);
  return new Intl.DateTimeFormat("en-IN", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/**
 * Return a short relative time string (e.g. "2 min ago", "3 days ago").
 */
export function timeAgo(isoString: string): string {
  const seconds = Math.floor(
    (Date.now() - new Date(isoString).getTime()) / 1000
  );
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

// ── Status display helpers ───────────────────────────────────────────────────

export type StatusConfig = {
  label: string;
  className: string; // Tailwind CSS classes for the badge
  dotClassName: string; // color for the status dot
};

export const STATUS_CONFIG: Record<DocumentStatus, StatusConfig> = {
  pending: {
    label: "Pending",
    className:
      "bg-yellow-500/15 text-yellow-400 ring-1 ring-yellow-500/30",
    dotClassName: "bg-yellow-400",
  },
  processing: {
    label: "Processing",
    className: "bg-blue-500/15 text-blue-400 ring-1 ring-blue-500/30",
    dotClassName: "bg-blue-400",
  },
  processed: {
    label: "Processed",
    className: "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30",
    dotClassName: "bg-emerald-400",
  },
  failed: {
    label: "Failed",
    className: "bg-red-500/15 text-red-400 ring-1 ring-red-500/30",
    dotClassName: "bg-red-400",
  },
  duplicate: {
    label: "Duplicate",
    className: "bg-purple-500/15 text-purple-400 ring-1 ring-purple-500/30",
    dotClassName: "bg-purple-400",
  },
  review_required: {
    label: "Review Needed",
    className: "bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30",
    dotClassName: "bg-amber-400",
  },
};

/**
 * Shorten a filename for display, keeping the extension visible.
 */
export function truncateFilename(name: string, maxLength = 40): string {
  if (name.length <= maxLength) return name;
  const ext = name.lastIndexOf(".");
  if (ext > 0) {
    const extension = name.slice(ext);
    const base = name.slice(0, maxLength - extension.length - 3);
    return `${base}...${extension}`;
  }
  return `${name.slice(0, maxLength - 3)}...`;
}
