/**
 * PARASITE — Processing & Monitored Folders Workspace (/processing)
 * =================================================================
 * Full folder management workspace:
 * - Configure multiple watched folders (dynamic Watchdog monitoring)
 * - Per-folder processing toggles: Auto-process, OCR, AI, Deduplication, Review
 * - Manual on-demand folder scan trigger ("Scan Now")
 * - Pause / Resume monitoring per folder
 * - Add new watched folder modal with quick suggestions
 * - Top metrics & compact recent processing activity feed
 */

"use client";

import { useCallback, useEffect, useState } from "react";
import {
  FolderSync,
  Plus,
  Play,
  Pause,
  Trash2,
  Scan,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Clock,
  Sparkles,
  Cpu,
  HardDrive,
  Folder,
  RefreshCw,
  Sliders,
  Check,
  X,
} from "lucide-react";

import {
  getWatchedFolders,
  createWatchedFolder,
  updateWatchedFolder,
  deleteWatchedFolder,
  scanWatchedFolder,
  getRecentLogs,
  ApiError,
} from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { TopBar } from "@/components/layout/TopBar";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import { timeAgo, formatDate } from "@/lib/utils";
import type {
  WatchedFolder,
  WatchedFolderCreatePayload,
  ProcessingLog,
} from "@/types";

function cleanEnteredPath(raw: string): string {
  let cleaned = raw.trim();
  while (
    (cleaned.startsWith("'") && cleaned.endsWith("'")) ||
    (cleaned.startsWith('"') && cleaned.endsWith('"'))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  cleaned = cleaned.replace(/^['"]+|['"]+$/g, "").trim();
  cleaned = cleaned.replace(/\\ /g, " ");
  if (cleaned.length > 1 && cleaned.endsWith("/")) {
    cleaned = cleaned.replace(/\/+$/, "");
  }
  return cleaned;
}

export default function ProcessingPage() {
  const { user } = useAuth();
  const [folders, setFolders] = useState<WatchedFolder[]>([]);
  const [logs, setLogs] = useState<ProcessingLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  // Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [scanningFolderId, setScanningFolderId] = useState<string | null>(null);
  const [updatingFolderId, setUpdatingFolderId] = useState<string | null>(null);

  // Form State
  const [newFolderName, setNewFolderName] = useState("");
  const [newFolderPath, setNewFolderPath] = useState("");
  const [newAutoProcess, setNewAutoProcess] = useState(true);
  const [newRunOcr, setNewRunOcr] = useState(true);
  const [newRunAi, setNewRunAi] = useState(true);
  const [newDetectDupes, setNewDetectDupes] = useState(true);
  const [newRequireReview, setNewRequireReview] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSubmitting, setFormSubmitting] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [foldersData, logsData] = await Promise.all([
        getWatchedFolders(),
        getRecentLogs(12),
      ]);
      setFolders(foldersData);
      setLogs(logsData);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load processing workspace."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData, user?.id]);

  // Notice auto-dismiss
  useEffect(() => {
    if (successNotice) {
      const timer = setTimeout(() => setSuccessNotice(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [successNotice]);

  // Folder actions
  const handleToggleActive = async (folder: WatchedFolder) => {
    setUpdatingFolderId(folder.id);
    try {
      const updated = await updateWatchedFolder(folder.id, {
        is_active: !folder.is_active,
      });
      setFolders((prev) =>
        prev.map((f) => (f.id === updated.id ? updated : f))
      );
      setSuccessNotice(
        `Folder "${folder.name}" ${updated.is_active ? "resumed" : "paused"}.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update folder status."
      );
    } finally {
      setUpdatingFolderId(null);
    }
  };

  const handleToggleOption = async (
    folder: WatchedFolder,
    key:
      | "process_automatically"
      | "run_ocr"
      | "run_ai"
      | "detect_duplicates"
      | "require_review"
  ) => {
    setUpdatingFolderId(folder.id);
    try {
      const updated = await updateWatchedFolder(folder.id, {
        [key]: !folder[key],
      });
      setFolders((prev) =>
        prev.map((f) => (f.id === updated.id ? updated : f))
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update folder configuration."
      );
    } finally {
      setUpdatingFolderId(null);
    }
  };

  const handleDeleteFolder = async (folder: WatchedFolder) => {
    if (!confirm(`Are you sure you want to unmonitor "${folder.name}"?`)) return;
    try {
      await deleteWatchedFolder(folder.id);
      setFolders((prev) => prev.filter((f) => f.id !== folder.id));
      setSuccessNotice(`Removed folder "${folder.name}" from monitoring.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to remove monitored folder."
      );
    }
  };

  const handleScanFolder = async (folder: WatchedFolder) => {
    setScanningFolderId(folder.id);
    try {
      const result = await scanWatchedFolder(folder.id);
      setSuccessNotice(
        `Scan completed for "${folder.name}": processed ${result.processed_count} files.`
      );
      await fetchData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to scan folder contents."
      );
    } finally {
      setScanningFolderId(null);
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPath = cleanEnteredPath(newFolderPath);
    if (!newFolderName.trim() || !cleanedPath) {
      setFormError("Both folder name and a valid directory path are required.");
      return;
    }

    setFormSubmitting(true);
    setFormError(null);
    try {
      const payload: WatchedFolderCreatePayload = {
        name: newFolderName.trim(),
        folder_path: cleanedPath,
        is_active: true,
        process_automatically: newAutoProcess,
        run_ocr: newRunOcr,
        run_ai: newRunAi,
        detect_duplicates: newDetectDupes,
        require_review: newRequireReview,
      };
      const created = await createWatchedFolder(payload);
      setFolders((prev) => [...prev, created]);
      setSuccessNotice(`Added and started monitoring folder "${created.name}". Ingesting files...`);
      setIsAddModalOpen(false);
      setNewFolderName("");
      setNewFolderPath("");
      // Refresh workspace data after brief delay to pick up initial file ingestion
      setTimeout(() => fetchData(), 1500);
      setTimeout(() => fetchData(), 5000);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to add monitored folder."
      );
    } finally {
      setFormSubmitting(false);
    }
  };

  const activeFoldersCount = folders.filter((f) => f.is_active).length;
  const totalProcessedCount = folders.reduce(
    (acc, f) => acc + (f.processed_count || 0),
    0
  );

  return (
    <div className="flex flex-col">
      <TopBar
        title="Processing"
        subtitle="Manage how PARASITE monitors and processes your documents"
      />

      <div className="flex-1 p-6 space-y-6 max-w-7xl">
        {/* Notice Banner */}
        {successNotice && (
          <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>{successNotice}</span>
            </div>
            <button
              onClick={() => setSuccessNotice(null)}
              className="hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* ── Top Metrics Row ─────────────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
            <div className="flex items-center justify-between text-white/50 text-xs">
              <span>Monitored Folders</span>
              <FolderSync className="h-4 w-4 text-indigo-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">
              {activeFoldersCount}{" "}
              <span className="text-xs text-white/40 font-normal">
                / {folders.length} active
              </span>
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
            <div className="flex items-center justify-between text-white/50 text-xs">
              <span>Folder Intake Volume</span>
              <HardDrive className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">
              {totalProcessedCount}{" "}
              <span className="text-xs text-white/40 font-normal">
                files ingested
              </span>
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
            <div className="flex items-center justify-between text-white/50 text-xs">
              <span>Intake Pipeline</span>
              <Cpu className="h-4 w-4 text-cyan-400" />
            </div>
            <p className="mt-2 text-sm font-semibold text-white/90">
              Watchdog Active
            </p>
            <p className="text-[11px] text-white/40 mt-0.5">
              80% deterministic · 20% AI
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
            <div className="flex items-center justify-between text-white/50 text-xs">
              <span>Recent Activity</span>
              <Clock className="h-4 w-4 text-amber-400" />
            </div>
            <p className="mt-2 text-sm font-semibold text-white/90">
              {logs.length > 0 ? timeAgo(logs[0].created_at) : "No recent events"}
            </p>
            <p className="text-[11px] text-white/40 mt-0.5">
              Audit log synchronized
            </p>
          </div>
        </div>

        {/* ── Monitored Folders List ──────────────────────────────────── */}
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">
                Monitored Folders
              </h2>
              <p className="text-xs text-white/40">
                PARASITE watches these folders on your computer for new documents.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={fetchData}
                className="flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs font-medium text-white/70 hover:bg-white/[0.06] hover:text-white transition-colors"
                title="Refresh"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>

              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-indigo-500 transition-colors"
              >
                <Plus className="h-4 w-4" />
                Add Monitored Folder
              </button>
            </div>
          </div>

          {/* Loading */}
          {loading && (
            <div className="flex justify-center py-16">
              <LoadingSpinner label="Loading folder workspace…" />
            </div>
          )}

          {/* Error */}
          {!loading && error && (
            <ErrorAlert
              message="Processing workspace alert"
              detail={error}
              onRetry={fetchData}
            />
          )}

          {/* Folder Cards */}
          {!loading && !error && folders.length === 0 && (
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-8 text-center">
              <FolderSync className="mx-auto h-8 w-8 text-white/30 mb-3" />
              <h3 className="text-sm font-semibold text-white">
                No monitored folders configured
              </h3>
              <p className="text-xs text-white/40 mt-1 max-w-md mx-auto">
                Add an incoming folder to watch files as they are saved or scanned onto your disk.
              </p>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
              >
                <Plus className="h-4 w-4" />
                Add Monitored Folder
              </button>
            </div>
          )}

          {!loading && !error && folders.length > 0 && (
            <div className="grid grid-cols-1 gap-4">
              {folders.map((folder) => {
                const isScanning = scanningFolderId === folder.id;
                const isUpdating = updatingFolderId === folder.id;

                return (
                  <div
                    key={folder.id}
                    className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 transition-all hover:border-white/[0.12]"
                  >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      {/* Left: Info & Path */}
                      <div className="space-y-2 flex-1">
                        <div className="flex items-center gap-2.5">
                          <h3 className="text-sm font-semibold text-white">
                            {folder.name}
                          </h3>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              folder.is_active
                                ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30"
                                : "bg-white/[0.06] text-white/40"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                folder.is_active
                                  ? "bg-emerald-400 animate-pulse"
                                  : "bg-white/30"
                              }`}
                            />
                            {folder.is_active ? "Active Watching" : "Paused"}
                          </span>
                        </div>

                        {/* Folder Path Box */}
                        <div className="flex items-center gap-2 rounded-lg bg-black/40 border border-white/[0.06] px-3 py-1.5 font-mono text-xs text-indigo-300 break-all max-w-2xl">
                          <Folder className="h-3.5 w-3.5 shrink-0 text-white/30" />
                          <span>{folder.folder_path}</span>
                        </div>

                        {/* Metadata counts */}
                        <div className="flex flex-wrap items-center gap-4 text-xs text-white/40 pt-1">
                          <span>
                            Processed:{" "}
                            <strong className="text-white/80 font-semibold">
                              {folder.processed_count}
                            </strong>{" "}
                            files
                          </span>
                          <span>·</span>
                          <span>
                            Last activity:{" "}
                            {folder.last_activity_at
                              ? timeAgo(folder.last_activity_at)
                              : "Never"}
                          </span>
                        </div>
                      </div>

                      {/* Right: Quick Action Buttons */}
                      <div className="flex items-center gap-2 shrink-0">
                        {/* Scan Now */}
                        <button
                          type="button"
                          onClick={() => handleScanFolder(folder)}
                          disabled={isScanning || !folder.is_active}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/80 hover:bg-white/[0.08] hover:text-white transition-colors disabled:opacity-40"
                          title="Process files currently sitting in this folder"
                        >
                          <Scan
                            className={`h-3.5 w-3.5 ${
                              isScanning ? "animate-spin text-indigo-400" : ""
                            }`}
                          />
                          {isScanning ? "Processing…" : "Process Existing Files"}
                        </button>

                        {/* Pause / Enable */}
                        <button
                          type="button"
                          onClick={() => handleToggleActive(folder)}
                          disabled={isUpdating}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                            folder.is_active
                              ? "border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
                              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                          }`}
                        >
                          {folder.is_active ? (
                            <>
                              <Pause className="h-3.5 w-3.5" />
                              Pause
                            </>
                          ) : (
                            <>
                              <Play className="h-3.5 w-3.5" />
                              Enable
                            </>
                          )}
                        </button>

                        {/* Delete */}
                        <button
                          type="button"
                          onClick={() => handleDeleteFolder(folder)}
                          className="rounded-lg border border-red-500/20 bg-red-500/5 p-1.5 text-red-400 hover:bg-red-500/15 transition-colors"
                          title="Unmonitor folder"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Per-folder Processing Toggles */}
                    <div className="mt-4 pt-3 border-t border-white/[0.04]">
                      <p className="text-[11px] uppercase tracking-wider text-white/40 font-medium mb-2">
                        Per-Folder Automated Pipeline Options:
                      </p>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5 text-xs">
                        {/* Auto-process */}
                        <label className="flex items-center gap-2 cursor-pointer rounded-lg border border-white/[0.04] bg-white/[0.01] px-2.5 py-1.5 hover:bg-white/[0.03]">
                          <input
                            type="checkbox"
                            checked={folder.process_automatically}
                            onChange={() =>
                              handleToggleOption(folder, "process_automatically")
                            }
                            className="rounded border-white/20 bg-white/10 text-indigo-600 focus:ring-0"
                          />
                          <span className="text-white/80">Auto-Process</span>
                        </label>

                        {/* OCR */}
                        <label className="flex items-center gap-2 cursor-pointer rounded-lg border border-white/[0.04] bg-white/[0.01] px-2.5 py-1.5 hover:bg-white/[0.03]">
                          <input
                            type="checkbox"
                            checked={folder.run_ocr}
                            onChange={() => handleToggleOption(folder, "run_ocr")}
                            className="rounded border-white/20 bg-white/10 text-indigo-600 focus:ring-0"
                          />
                          <span className="text-white/80">Run OCR</span>
                        </label>

                        {/* Local AI */}
                        <label className="flex items-center gap-2 cursor-pointer rounded-lg border border-white/[0.04] bg-white/[0.01] px-2.5 py-1.5 hover:bg-white/[0.03]">
                          <input
                            type="checkbox"
                            checked={folder.run_ai}
                            onChange={() => handleToggleOption(folder, "run_ai")}
                            className="rounded border-white/20 bg-white/10 text-indigo-600 focus:ring-0"
                          />
                          <span className="text-white/80">Ollama AI</span>
                        </label>

                        {/* Deduplication */}
                        <label className="flex items-center gap-2 cursor-pointer rounded-lg border border-white/[0.04] bg-white/[0.01] px-2.5 py-1.5 hover:bg-white/[0.03]">
                          <input
                            type="checkbox"
                            checked={folder.detect_duplicates}
                            onChange={() =>
                              handleToggleOption(folder, "detect_duplicates")
                            }
                            className="rounded border-white/20 bg-white/10 text-indigo-600 focus:ring-0"
                          />
                          <span className="text-white/80">Deduplicate</span>
                        </label>

                        {/* Review Required */}
                        <label className="flex items-center gap-2 cursor-pointer rounded-lg border border-white/[0.04] bg-white/[0.01] px-2.5 py-1.5 hover:bg-white/[0.03]">
                          <input
                            type="checkbox"
                            checked={folder.require_review}
                            onChange={() =>
                              handleToggleOption(folder, "require_review")
                            }
                            className="rounded border-white/20 bg-white/10 text-indigo-600 focus:ring-0"
                          />
                          <span className="text-white/80">Review Gate</span>
                        </label>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Compact Recent Processing Feed ─────────────────────────── */}
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Live Processing Feed
              </h3>
              <p className="text-xs text-white/30">
                Recent stage execution events and deterministic storage transitions
              </p>
            </div>
            <span className="text-xs text-white/40 font-mono">
              Last {logs.length} operations
            </span>
          </div>

          {logs.length === 0 ? (
            <p className="text-xs text-white/30 py-4 text-center">
              No processing logs recorded yet.
            </p>
          ) : (
            <div className="space-y-2">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.03] bg-white/[0.01] px-3.5 py-2 text-xs hover:bg-white/[0.03] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`inline-block h-2 w-2 rounded-full shrink-0 ${
                        log.status === "completed"
                          ? "bg-emerald-400"
                          : log.status === "failed"
                          ? "bg-red-400"
                          : "bg-indigo-400"
                      }`}
                    />
                    <span className="font-mono text-white/40 text-[11px] shrink-0">
                      [{log.stage}]
                    </span>
                    <span className="truncate text-white/80" title={log.message}>
                      {log.message}
                    </span>
                  </div>
                  <span className="text-white/30 text-[11px] shrink-0">
                    {timeAgo(log.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── Add Folder Modal ────────────────────────────────────────── */}
        {isAddModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-xl border border-white/[0.1] bg-[#161722] p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                <h3 className="text-base font-semibold text-white">
                  Add Monitored Folder
                </h3>
                <button
                  onClick={() => setIsAddModalOpen(false)}
                  className="text-white/40 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {formError && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                  {formError}
                </div>
              )}

              <form onSubmit={handleCreateFolder} className="space-y-4">
                <div>
                  <label className="text-xs font-medium text-white/70 block mb-1">
                    Folder Name / Label *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Scanned Invoices, Downloads Drop"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    className="w-full rounded-lg border border-white/[0.08] bg-black/40 px-3 py-2 text-sm text-white placeholder-white/20 focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-white/70 block mb-1">
                    Directory Path on Server *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. storage/incoming or /Users/.../Documents"
                    value={newFolderPath}
                    onChange={(e) => setNewFolderPath(e.target.value)}
                    className="w-full rounded-lg border border-white/[0.08] bg-black/40 px-3 py-2 text-sm font-mono text-indigo-300 placeholder-white/20 focus:border-indigo-500 focus:outline-none"
                  />
                  {/* Preset quick buttons */}
                  <div className="mt-2 flex items-center gap-2 text-xs">
                    <span className="text-white/40">Presets:</span>
                    <button
                      type="button"
                      onClick={() => {
                        setNewFolderName("Incoming Documents");
                        setNewFolderPath("storage/incoming");
                      }}
                      className="rounded bg-white/[0.05] px-2 py-0.5 text-[11px] text-white/60 hover:bg-white/[0.1] hover:text-white"
                    >
                      storage/incoming
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewFolderName("Scanner Inbox");
                        setNewFolderPath("storage/inbox");
                      }}
                      className="rounded bg-white/[0.05] px-2 py-0.5 text-[11px] text-white/60 hover:bg-white/[0.1] hover:text-white"
                    >
                      storage/inbox
                    </button>
                  </div>
                </div>

                {/* Processing options */}
                <div className="rounded-lg border border-white/[0.06] bg-black/30 p-3 space-y-2 text-xs">
                  <p className="font-semibold text-white/70 text-[11px] uppercase tracking-wider">
                    Pipeline Execution Settings
                  </p>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newAutoProcess}
                      onChange={(e) => setNewAutoProcess(e.target.checked)}
                      className="rounded border-white/20 bg-white/10 text-indigo-600 focus:ring-0"
                    />
                    <span className="text-white/80">
                      Process files automatically when added
                    </span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newRunOcr}
                      onChange={(e) => setNewRunOcr(e.target.checked)}
                      className="rounded border-white/20 bg-white/10 text-indigo-600 focus:ring-0"
                    />
                    <span className="text-white/80">
                      Run Tesseract OCR on images and non-searchable PDFs
                    </span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newRunAi}
                      onChange={(e) => setNewRunAi(e.target.checked)}
                      className="rounded border-white/20 bg-white/10 text-indigo-600 focus:ring-0"
                    />
                    <span className="text-white/80">
                      Extract structured metadata via local Ollama LLM
                    </span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newDetectDupes}
                      onChange={(e) => setNewDetectDupes(e.target.checked)}
                      className="rounded border-white/20 bg-white/10 text-indigo-600 focus:ring-0"
                    />
                    <span className="text-white/80">
                      Detect and isolate SHA-256 duplicate files
                    </span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newRequireReview}
                      onChange={(e) => setNewRequireReview(e.target.checked)}
                      className="rounded border-white/20 bg-white/10 text-indigo-600 focus:ring-0"
                    />
                    <span className="text-white/80">
                      Flag low-confidence or missing schemas for human review
                    </span>
                  </label>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="rounded-lg border border-white/[0.08] px-4 py-2 text-xs font-medium text-white/60 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={formSubmitting}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    {formSubmitting ? "Adding…" : "Start Monitoring"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
