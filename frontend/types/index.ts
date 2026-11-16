/**
 * PARASITE — Shared TypeScript Types
 * ====================================
 * These types mirror the Pydantic schemas from the FastAPI backend.
 * They are the single source of truth for all API data shapes in the frontend.
 */

// ── Document status ─────────────────────────────────────────────────────────

export type DocumentStatus =
  | "pending"
  | "processing"
  | "processed"
  | "failed"
  | "duplicate"
  | "review_required";

// ── Processing Log ──────────────────────────────────────────────────────────

export interface ProcessingLog {
  id: string;
  document_id: string;
  stage: string;
  status: string;
  message: string;
  created_at: string;
}

// ── Document record ─────────────────────────────────────────────────────────

export interface Document {
  id: string;
  original_filename: string;
  stored_filename?: string | null;
  file_path?: string | null;
  document_type?: string | null;
  mime_type?: string | null;
  file_size_bytes?: number | null;
  sha256_hash?: string | null;
  status: DocumentStatus;
  confidence_score?: number | null;
  extracted_text?: string | null;
  extracted_metadata?: Record<string, unknown> | null;
  error_detail?: string | null;
  created_at: string; // ISO 8601 UTC string
  updated_at: string; // ISO 8601 UTC string
  logs?: ProcessingLog[];
}

// ── API response shapes ─────────────────────────────────────────────────────

export interface DocumentListResponse {
  total: number;
  items: Document[];
}

export interface DocumentUploadResponse {
  document: Document;
  is_duplicate: boolean;
  duplicate_of_id?: string | null;
  message: string;
}

export interface WatcherStatus {
  running: boolean;
  incoming_path: string;
  status?: string;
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
  duplicate: number;
  review_required: number;
  recent: Document[];
}
