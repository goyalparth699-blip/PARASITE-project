/**
 * PARASITE — API Client
 * ======================
 * Typed HTTP client for all backend API calls.
 *
 * Design:
 * - All functions are async and throw ApiError on non-2xx responses.
 * - The base URL is read from NEXT_PUBLIC_API_URL (never hardcoded).
 * - No mock data — if the backend is unavailable, errors surface clearly.
 * - Typed request bodies and responses throughout.
 */

import type {
  ChangePasswordPayload,
  CreateDocumentPayload,
  DashboardAnalyticsResponse,
  Document,
  DocumentListResponse,
  DocumentUploadResponse,
  FolderScanResponse,
  LoginPayload,
  ProcessingLog,
  RegisterPayload,
  TokenResponse,
  UpdateDocumentPayload,
  UpdateProfilePayload,
  User,
  UserSettings,
  WatchedFolder,
  WatchedFolderCreatePayload,
  WatchedFolderUpdatePayload,
  WatcherStatus,
} from "@/types";

// ── Configuration ────────────────────────────────────────────────────────────

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

// ── Error class ──────────────────────────────────────────────────────────────

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly detail?: unknown
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// ── Auth helper ──────────────────────────────────────────────────────────────

export function getStoredToken(): string | null {
  if (typeof window !== "undefined") {
    try {
      return localStorage.getItem("parasite_auth_token");
    } catch {
      return null;
    }
  }
  return null;
}

export function setStoredToken(token: string | null): void {
  if (typeof window !== "undefined") {
    try {
      if (token) {
        localStorage.setItem("parasite_auth_token", token);
      } else {
        localStorage.removeItem("parasite_auth_token");
      }
    } catch {
      // Ignore storage errors in private mode
    }
  }
}

function getAuthHeaders(): Record<string, string> {
  const token = getStoredToken();
  if (token) {
    return { Authorization: `Bearer ${token}` };
  }
  return {};
}

// ── Internal fetch helper ────────────────────────────────────────────────────

async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${API_BASE_URL}${path}`;

  let response: Response;
  try {
    const authHeaders = getAuthHeaders();
    response = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...authHeaders,
        ...options.headers,
      },
    });
  } catch (networkError) {
    // Network-level failure (e.g. backend not running)
    throw new ApiError(
      0,
      `Cannot reach the PARASITE API at ${API_BASE_URL}. ` +
        "Make sure the backend is running (uvicorn app.main:app --reload).",
      networkError
    );
  }

  if (!response.ok) {
    let detail: unknown;
    try {
      detail = await response.json();
    } catch {
      detail = await response.text();
    }
    const message =
      typeof detail === "object" &&
      detail !== null &&
      "detail" in detail &&
      typeof (detail as { detail: unknown }).detail === "string"
        ? (detail as { detail: string }).detail
        : `HTTP ${response.status} ${response.statusText}`;

    throw new ApiError(response.status, message, detail);
  }

  // Handle 204 No Content
  if (response.status === 204) {
    return undefined as unknown as T;
  }

  return response.json() as Promise<T>;
}

// ── Health ───────────────────────────────────────────────────────────────────

export async function getHealth(): Promise<{
  status: string;
  service: string;
  version: string;
  timestamp: string;
}> {
  return apiFetch("/health");
}

export async function getDiagnostics(): Promise<{
  status: string;
  timestamp: string;
  services: Array<{ name: string; status: string; detail: string | null }>;
}> {
  return apiFetch("/health/diagnostics");
}

// ── Dashboard Analytics ─────────────────────────────────────────────────────

export async function getAnalytics(
  timeRange: string = "all"
): Promise<DashboardAnalyticsResponse> {
  const query = new URLSearchParams({ time_range: timeRange });
  return apiFetch<DashboardAnalyticsResponse>(`/api/analytics?${query.toString()}`);
}

// ── Documents ─────────────────────────────────────────────────────────────────

export interface ListDocumentsParams {
  status?: string;
  search?: string;
  document_type?: string;
  file_type?: string;
  is_duplicate?: boolean;
  review_required?: boolean;
  date_range?: string;
  sort_by?: string;
  sort_order?: "asc" | "desc" | string;
  skip?: number;
  limit?: number;
}

export async function listDocuments(
  params?: ListDocumentsParams
): Promise<DocumentListResponse> {
  const query = new URLSearchParams();
  if (params?.status) query.set("status", params.status);
  if (params?.search) query.set("search", params.search);
  if (params?.document_type) query.set("document_type", params.document_type);
  if (params?.file_type) query.set("file_type", params.file_type);
  if (params?.is_duplicate !== undefined)
    query.set("is_duplicate", String(params.is_duplicate));
  if (params?.review_required !== undefined)
    query.set("review_required", String(params.review_required));
  if (params?.date_range) query.set("date_range", params.date_range);
  if (params?.sort_by) query.set("sort_by", params.sort_by);
  if (params?.sort_order) query.set("sort_order", params.sort_order);
  if (params?.skip !== undefined) query.set("skip", String(params.skip));
  if (params?.limit !== undefined) query.set("limit", String(params.limit));

  const qs = query.toString();
  return apiFetch<DocumentListResponse>(`/api/documents${qs ? `?${qs}` : ""}`);
}

export async function getDocument(id: string): Promise<Document> {
  return apiFetch<Document>(`/api/documents/${id}`);
}

export async function createDocument(
  payload: CreateDocumentPayload
): Promise<Document> {
  return apiFetch<Document>("/api/documents", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateDocument(
  id: string,
  payload: UpdateDocumentPayload
): Promise<Document> {
  return apiFetch<Document>(`/api/documents/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function uploadDocument(
  file: File
): Promise<DocumentUploadResponse> {
  const formData = new FormData();
  formData.append("file", file);

  const url = `${API_BASE_URL}/api/documents/upload`;
  let response: Response;
  try {
    const authHeaders = getAuthHeaders();
    response = await fetch(url, {
      method: "POST",
      headers: {
        ...authHeaders,
      },
      body: formData,
    });
  } catch (networkError) {
    throw new ApiError(
      0,
      `Cannot reach the PARASITE API at ${API_BASE_URL}. Ensure the backend server is running.`,
      networkError
    );
  }

  if (!response.ok) {
    let detail: unknown;
    try {
      detail = await response.json();
    } catch {
      detail = await response.text();
    }
    const message =
      typeof detail === "object" &&
      detail !== null &&
      "detail" in detail &&
      typeof (detail as { detail: unknown }).detail === "string"
        ? (detail as { detail: string }).detail
        : `HTTP ${response.status} ${response.statusText}`;

    throw new ApiError(response.status, message, detail);
  }

  return response.json() as Promise<DocumentUploadResponse>;
}

export async function getDocumentLogs(id: string): Promise<ProcessingLog[]> {
  return apiFetch<ProcessingLog[]>(`/api/documents/${id}/logs`);
}

export async function getRecentLogs(limit = 100): Promise<ProcessingLog[]> {
  return apiFetch<ProcessingLog[]>(`/api/logs?limit=${limit}`);
}

export function getDownloadUrl(id: string): string {
  const token = getStoredToken();
  return `${API_BASE_URL}/api/documents/${id}/download${token ? `?token=${token}` : ""}`;
}

export function getPreviewUrl(id: string): string {
  const token = getStoredToken();
  return `${API_BASE_URL}/api/documents/${id}/preview${token ? `?token=${token}` : ""}`;
}

export async function retryDocument(id: string): Promise<Document> {
  return apiFetch<Document>(`/api/documents/${id}/retry`, {
    method: "POST",
  });
}

export async function approveDocument(id: string): Promise<Document> {
  return apiFetch<Document>(`/api/documents/${id}/approve`, {
    method: "POST",
  });
}

// ── Watched Folders ──────────────────────────────────────────────────────────

export async function getWatchedFolders(): Promise<WatchedFolder[]> {
  return apiFetch<WatchedFolder[]>("/api/watched-folders");
}

export async function createWatchedFolder(
  payload: WatchedFolderCreatePayload
): Promise<WatchedFolder> {
  return apiFetch<WatchedFolder>("/api/watched-folders", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateWatchedFolder(
  id: string,
  payload: WatchedFolderUpdatePayload
): Promise<WatchedFolder> {
  return apiFetch<WatchedFolder>(`/api/watched-folders/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteWatchedFolder(id: string): Promise<void> {
  return apiFetch<void>(`/api/watched-folders/${id}`, {
    method: "DELETE",
  });
}

export async function scanWatchedFolder(id: string): Promise<FolderScanResponse> {
  return apiFetch<FolderScanResponse>(`/api/watched-folders/${id}/scan`, {
    method: "POST",
  });
}

// ── User Settings ───────────────────────────────────────────────────────────

export async function getUserSettings(): Promise<UserSettings> {
  return apiFetch<UserSettings>("/api/settings");
}

export async function updateUserSettings(
  payload: Partial<UserSettings>
): Promise<UserSettings> {
  return apiFetch<UserSettings>("/api/settings", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function resetUserSettings(): Promise<UserSettings> {
  return apiFetch<UserSettings>("/api/settings/reset", {
    method: "POST",
  });
}

// ── Legacy Watcher Control ───────────────────────────────────────────────────

export async function getWatcherStatus(): Promise<WatcherStatus> {
  return apiFetch<WatcherStatus>("/api/watcher/status");
}

export async function startWatcher(): Promise<WatcherStatus> {
  return apiFetch<WatcherStatus>("/api/watcher/start", { method: "POST" });
}

export async function stopWatcher(): Promise<WatcherStatus> {
  return apiFetch<WatcherStatus>("/api/watcher/stop", { method: "POST" });
}

// ── Authentication & User Account ───────────────────────────────────────────

export async function loginUser(payload: LoginPayload): Promise<TokenResponse> {
  const data = await apiFetch<TokenResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  setStoredToken(data.access_token);
  return data;
}

export async function registerUser(payload: RegisterPayload): Promise<TokenResponse> {
  const data = await apiFetch<TokenResponse>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  setStoredToken(data.access_token);
  return data;
}

export async function getCurrentUser(): Promise<User> {
  return apiFetch<User>("/api/auth/me");
}

export async function updateUserProfile(payload: UpdateProfilePayload): Promise<User> {
  return apiFetch<User>("/api/auth/profile", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function changePassword(payload: ChangePasswordPayload): Promise<{ message: string }> {
  return apiFetch<{ message: string }>("/api/auth/change-password", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function seedDemoUser(): Promise<User> {
  return apiFetch<User>("/api/auth/seed-demo", {
    method: "POST",
  });
}
