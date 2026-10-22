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
  CreateDocumentPayload,
  Document,
  DocumentListResponse,
  UpdateDocumentPayload,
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

// ── Internal fetch helper ────────────────────────────────────────────────────

async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${API_BASE_URL}${path}`;

  let response: Response;
  try {
    response = await fetch(url, {
      headers: { "Content-Type": "application/json", ...options.headers },
      ...options,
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

// ── Documents ─────────────────────────────────────────────────────────────────

export async function listDocuments(params?: {
  status?: string;
  search?: string;
  skip?: number;
  limit?: number;
}): Promise<DocumentListResponse> {
  const query = new URLSearchParams();
  if (params?.status) query.set("status", params.status);
  if (params?.search) query.set("search", params.search);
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
