/**
 * PARASITE — Shared TypeScript Types
 * ====================================
 * These types mirror the Pydantic schemas from the FastAPI backend.
 * They are the single source of truth for all API data shapes in the frontend.
 */

// ── Document status ─────────────────────────────────────────────────────────

export type DocumentStatus = "pending" | "processing" | "processed" | "failed";

// ── Document record ─────────────────────────────────────────────────────────

export interface Document {
  id: string;
  original_filename: string;
  document_type: string | null;
  file_size_bytes: number | null;
  status: DocumentStatus;
  error_detail: string | null;
  created_at: string; // ISO 8601 UTC string
  updated_at: string; // ISO 8601 UTC string
}

// ── API response shapes ─────────────────────────────────────────────────────

export interface DocumentListResponse {
  total: number;
  items: Document[];
}

// ── Create / Update payloads ────────────────────────────────────────────────

export interface CreateDocumentPayload {
  original_filename: string;
  document_type?: string | null;
  file_size_bytes?: number | null;
}

export interface UpdateDocumentPayload {
  original_filename?: string;
  document_type?: string | null;
  file_size_bytes?: number | null;
  status?: DocumentStatus;
  error_detail?: string | null;
}

// ── Generic API response states ─────────────────────────────────────────────

export type ApiState<T> =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; data: T }
  | { status: "error"; message: string };

// ── Dashboard summary ───────────────────────────────────────────────────────

export interface DashboardSummary {
  total: number;
  pending: number;
  processing: number;
  processed: number;
  failed: number;
  recent: Document[];
}
