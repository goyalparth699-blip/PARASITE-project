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
  user_id?: string | null;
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

// ── Watched Folders ──────────────────────────────────────────────────────────

export interface WatchedFolder {
  id: string;
  user_id?: string | null;
  name: string;
  folder_path: string;
  is_active: boolean;
  process_automatically: boolean;
  move_processed: boolean;
  detect_duplicates: boolean;
  run_ocr: boolean;
  run_ai: boolean;
  require_review: boolean;
  processed_count: number;
  last_activity_at?: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface WatchedFolderCreatePayload {
  name: string;
  folder_path: string;
  is_active?: boolean;
  process_automatically?: boolean;
  move_processed?: boolean;
  detect_duplicates?: boolean;
  run_ocr?: boolean;
  run_ai?: boolean;
  require_review?: boolean;
}

export interface WatchedFolderUpdatePayload {
  name?: string;
  is_active?: boolean;
  process_automatically?: boolean;
  move_processed?: boolean;
  detect_duplicates?: boolean;
  run_ocr?: boolean;
  run_ai?: boolean;
  require_review?: boolean;
}

export interface FolderScanResponse {
  folder: string;
  processed_count: number;
  files: string[];
}

// ── User Settings ───────────────────────────────────────────────────────────

export interface UserSettings {
  user_display_name: string;
  default_view: "table" | "cards";
  date_format: string;
  default_sort_field: string;
  default_sort_order: "asc" | "desc";
  default_status_filter: string;
  default_type_filter: string;
  auto_process: boolean;
  detect_duplicates: boolean;
  enable_ocr: boolean;
  enable_ai: boolean;
  confidence_threshold: number;
  notification_on_success: boolean;
  notification_on_failure: boolean;
  notification_on_duplicate: boolean;
  notification_on_review: boolean;
  default_incoming_folder: string;
  default_organized_folder: string;
  theme: string;
}

// ── Dashboard Analytics ─────────────────────────────────────────────────────

export interface AnalyticsSummary {
  total: number;
  processed: number;
  processing: number;
  failed: number;
  duplicate: number;
  review_required: number;
  pending: number;
  success_rate: number;
  avg_confidence: number;
}

export interface TypeDistributionItem {
  type: string;
  count: number;
  percentage: number;
  color: string;
}

export interface StatusDistributionItem {
  status: string;
  label: string;
  count: intNumber;
  color: string;
}

// Helper alias
type intNumber = number;

export interface OutcomeByTypeItem {
  type: string;
  processed: number;
  review_required: number;
  duplicate: number;
  failed: number;
  total: number;
}

export interface ProcessingTrendItem {
  date: string;
  label: string;
  total: number;
  processed: number;
  failed: number;
  duplicate: number;
}

export interface DashboardAnalyticsResponse {
  time_range: string;
  summary: AnalyticsSummary;
  type_distribution: TypeDistributionItem[];
  status_distribution: StatusDistributionItem[];
  outcomes_by_type: OutcomeByTypeItem[];
  processing_trend: ProcessingTrendItem[];
  recent_documents: Document[];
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

// ── Legacy Dashboard summary ────────────────────────────────────────────────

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

// ── User & Authentication ───────────────────────────────────────────────────

export interface User {
  id: string;
  email: string;
  display_name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  email: string;
  display_name: string;
  password: string;
}

export interface ChangePasswordPayload {
  current_password: string;
  new_password: string;
}

export interface UpdateProfilePayload {
  display_name: string;
}
