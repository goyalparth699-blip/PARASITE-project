/**
 * PARASITE — Automations Page (/automations)
 * ============================================
 * Live management of background watchers and automated ingestion pipelines.
 * Allows starting and stopping the incoming folder watcher service.
 */

"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Workflow,
  Play,
  Square,
  FolderSync,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Folder,
  ArrowRight,
  ShieldCheck,
  Cpu,
} from "lucide-react";

import { getWatcherStatus, startWatcher, stopWatcher, ApiError } from "@/lib/api";
import { TopBar } from "@/components/layout/TopBar";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import type { WatcherStatus } from "@/types";

export default function AutomationsPage() {
  const [status, setStatus] = useState<WatcherStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getWatcherStatus();
      setStatus(data);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to connect to automation backend."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const handleStart = async () => {
    setActionLoading(true);
    setError(null);
    try {
      const data = await startWatcher();
      setStatus(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start watcher.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleStop = async () => {
    setActionLoading(true);
    setError(null);
    try {
      const data = await stopWatcher();
      setStatus(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to stop watcher.");
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="flex flex-col">
      <TopBar
        title="Automations"
        subtitle="Configurable background watchers and deterministic trigger-condition pipelines"
      />

      <div className="flex-1 p-6 max-w-5xl space-y-6">
        {/* Loading */}
        {loading && (
          <div className="flex justify-center py-16">
            <LoadingSpinner label="Checking watcher status…" />
          </div>
        )}

        {/* Error */}
        {!loading && error && (
          <ErrorAlert
            message="Automation service alert"
            detail={error}
            onRetry={fetchStatus}
          />
        )}

        {/* Watcher Card */}
        {!loading && status && (
          <div className="space-y-6">
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-white/[0.06] pb-5">
                <div className="flex items-start gap-4">
                  <div
                    className={`rounded-xl p-3 ${
                      status.running
                        ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30"
                        : "bg-white/[0.05] text-white/40 ring-1 ring-white/[0.08]"
                    }`}
                  >
                    <FolderSync className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-semibold text-white">
                        Incoming Folder Watcher
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          status.running
                            ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30"
                            : "bg-white/[0.06] text-white/40"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            status.running ? "bg-emerald-400 animate-pulse" : "bg-white/30"
                          }`}
                        />
                        {status.running ? "Active & Monitoring" : "Stopped"}
                      </span>
                    </div>
                    <p className="text-xs text-white/40 mt-1">
                      Monitors directory using Watchdog filesystem events for automatic ingestion
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    onClick={fetchStatus}
                    className="p-2 text-white/40 hover:text-white hover:bg-white/[0.05] rounded-lg transition-colors"
                    title="Refresh"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>

                  {status.running ? (
                    <button
                      type="button"
                      onClick={handleStop}
                      disabled={actionLoading}
                      className="inline-flex items-center gap-2 rounded-lg bg-red-600/20 text-red-300 border border-red-500/30 px-4 py-2 text-xs font-semibold hover:bg-red-600/30 transition-colors disabled:opacity-50"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                      Stop Watcher
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStart}
                      disabled={actionLoading}
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 text-white px-4 py-2 text-xs font-semibold hover:bg-emerald-500 transition-colors shadow-sm disabled:opacity-50"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Start Watcher
                    </button>
                  )}
                </div>
              </div>

              {/* Watcher Details */}
              <div className="mt-5 space-y-4">
                <div>
                  <label className="text-xs font-medium uppercase tracking-wider text-white/40">
                    Monitored Directory Path
                  </label>
                  <div className="mt-1 flex items-center gap-2 rounded-lg bg-black/40 border border-white/[0.06] px-3.5 py-2.5 font-mono text-xs text-indigo-300 break-all">
                    <Folder className="h-4 w-4 shrink-0 text-white/30" />
                    {status.incoming_path}
                  </div>
                </div>

                <p className="text-xs text-white/50">
                  Drop any file (.pdf, .png, .jpg, .tiff, .txt, .docx) into this folder.
                  The watcher checks file stability, triggers the deterministic pipeline (validation, SHA-256 deduplication, categorization, organization), logs every step, and cleans up the incoming staging area.
                </p>
              </div>
            </div>

            {/* Pipeline Architecture Visual */}
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-6 space-y-4">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Cpu className="h-4 w-4 text-indigo-400" />
                Deterministic Automation Workflow (80% Architecture)
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                <div className="rounded-lg border border-white/[0.06] bg-black/30 p-3.5">
                  <div className="flex items-center gap-2 text-indigo-300 font-semibold mb-1">
                    <ShieldCheck className="h-4 w-4" />
                    1. Intake & Validation
                  </div>
                  <p className="text-white/40 leading-relaxed">
                    MIME inspection, file size limits (25MB), magic byte verification, and path traversal sanitization.
                  </p>
                </div>

                <div className="rounded-lg border border-white/[0.06] bg-black/30 p-3.5">
                  <div className="flex items-center gap-2 text-purple-300 font-semibold mb-1">
                    <Workflow className="h-4 w-4" />
                    2. SHA-256 Deduplication
                  </div>
                  <p className="text-white/40 leading-relaxed">
                    Bit-level cryptographic hash check against PostgreSQL index. Duplicates routed to storage/duplicates without re-processing.
                  </p>
                </div>

                <div className="rounded-lg border border-white/[0.06] bg-black/30 p-3.5">
                  <div className="flex items-center gap-2 text-amber-300 font-semibold mb-1">
                    <Cpu className="h-4 w-4" />
                    3. AI & Text Extraction
                  </div>
                  <p className="text-white/40 leading-relaxed">
                    Digital extraction or Tesseract OCR, Ollama Qwen 3.5 structured field extraction, schema validation.
                  </p>
                </div>

                <div className="rounded-lg border border-white/[0.06] bg-black/30 p-3.5">
                  <div className="flex items-center gap-2 text-emerald-300 font-semibold mb-1">
                    <CheckCircle2 className="h-4 w-4" />
                    4. Deterministic Storage
                  </div>
                  <p className="text-white/40 leading-relaxed">
                    Deterministic timestamped renaming and categorization into storage/organized/(invoices|certificates|reports|etc).
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
