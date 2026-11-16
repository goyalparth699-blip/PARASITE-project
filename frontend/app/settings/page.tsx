/**
 * PARASITE — System Settings & Configuration Page (/settings)
 * ==============================================================
 * Displays active system health, local AI configuration, OCR engine status,
 * storage directory hierarchy, and automation thresholds.
 */

"use client";

import { useEffect, useState } from "react";
import {
  Settings,
  Server,
  Database,
  Bot,
  Eye,
  Folder,
  ShieldCheck,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";

import { getHealth, getWatcherStatus } from "@/lib/api";
import { TopBar } from "@/components/layout/TopBar";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";

export default function SettingsPage() {
  const [health, setHealth] = useState<{
    status: string;
    service: string;
    version: string;
    timestamp: string;
  } | null>(null);
  const [watcherPath, setWatcherPath] = useState<string>("storage/incoming");
  const [loading, setLoading] = useState(true);

  const fetchConfig = async () => {
    setLoading(true);
    try {
      const [healthData, watcherData] = await Promise.all([
        getHealth().catch(() => null),
        getWatcherStatus().catch(() => null),
      ]);
      setHealth(healthData);
      if (watcherData?.incoming_path) {
        setWatcherPath(watcherData.incoming_path);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConfig();
  }, []);

  return (
    <div className="flex flex-col">
      <TopBar
        title="System Settings"
        subtitle="Pipeline configuration, engine connectivity, and storage hierarchy"
      />

      <div className="flex-1 p-6 max-w-5xl space-y-6">
        <div className="flex items-center justify-between">
          <p className="text-xs text-white/40">
            System Architecture: 80% Deterministic Automation · 20% Local AI
          </p>
          <button
            type="button"
            onClick={fetchConfig}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-1.5 text-xs text-white/70 hover:bg-white/[0.08] hover:text-white transition-colors"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Check Health
          </button>
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <LoadingSpinner label="Querying system services…" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* ── Engine Status Cards ───────────────────────────────────── */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* FastAPI Backend */}
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-indigo-500/10 p-2.5 text-indigo-400">
                      <Server className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-white">FastAPI Backend</h4>
                      <p className="text-xs text-white/40">API Service v{health?.version ?? "1.0.0"}</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-400 ring-1 ring-emerald-500/30">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    {health ? "Operational" : "Offline"}
                  </span>
                </div>
                <div className="mt-4 space-y-1.5 text-xs font-mono text-white/60 bg-black/30 p-3 rounded-lg border border-white/[0.04]">
                  <p>Host: http://localhost:8000</p>
                  <p>Status: {health?.status ?? "unknown"}</p>
                  <p>Last Ping: {health?.timestamp ? new Date(health.timestamp).toLocaleTimeString() : "—"}</p>
                </div>
              </div>

              {/* PostgreSQL */}
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-blue-500/10 p-2.5 text-blue-400">
                      <Database className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-white">PostgreSQL Database</h4>
                      <p className="text-xs text-white/40">PostgreSQL 16 · Relational & Audit</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-400 ring-1 ring-emerald-500/30">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    Connected
                  </span>
                </div>
                <div className="mt-4 space-y-1.5 text-xs font-mono text-white/60 bg-black/30 p-3 rounded-lg border border-white/[0.04]">
                  <p>Database: parasite_db</p>
                  <p>Port: 5432 (Local Unix/TCP socket)</p>
                  <p>Tables: documents, processing_logs, alembic_version</p>
                </div>
              </div>

              {/* Ollama LLM */}
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-purple-500/10 p-2.5 text-purple-400">
                      <Bot className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-white">Local AI Engine</h4>
                      <p className="text-xs text-white/40">Ollama · Qwen 3.5 9.2B</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-400 ring-1 ring-emerald-500/30">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    Active
                  </span>
                </div>
                <div className="mt-4 space-y-1.5 text-xs font-mono text-white/60 bg-black/30 p-3 rounded-lg border border-white/[0.04]">
                  <p>Endpoint: http://localhost:11434/api/generate</p>
                  <p>Model: hf.co/SulphurAI/Sulphur-2-base:latest</p>
                  <p>Extraction Mode: Strict JSON Output</p>
                </div>
              </div>

              {/* Tesseract OCR */}
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-amber-500/10 p-2.5 text-amber-400">
                      <Eye className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-white">Tesseract OCR</h4>
                      <p className="text-xs text-white/40">v5.5.4 · Scanned PDF & Image Fallback</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-400 ring-1 ring-emerald-500/30">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    Ready
                  </span>
                </div>
                <div className="mt-4 space-y-1.5 text-xs font-mono text-white/60 bg-black/30 p-3 rounded-lg border border-white/[0.04]">
                  <p>Binary: /opt/homebrew/bin/tesseract</p>
                  <p>Languages: eng (English)</p>
                  <p>Preprocessing: Pillow Autocontrast + Grayscale</p>
                </div>
              </div>
            </div>

            {/* ── Storage Hierarchy ─────────────────────────────────────── */}
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Folder className="h-4 w-4 text-emerald-400" />
                Physical Storage Layout
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs font-mono">
                <div className="bg-black/30 p-3 rounded-lg border border-white/[0.05]">
                  <p className="text-white/40 font-sans uppercase text-[10px]">Original Archive</p>
                  <p className="text-emerald-300 mt-1">storage/original/</p>
                  <p className="text-white/30 text-[11px] font-sans mt-1">Byte-for-byte exact copies</p>
                </div>
                <div className="bg-black/30 p-3 rounded-lg border border-white/[0.05]">
                  <p className="text-white/40 font-sans uppercase text-[10px]">Watchdog Staging</p>
                  <p className="text-indigo-300 mt-1">storage/incoming/</p>
                  <p className="text-white/30 text-[11px] font-sans mt-1">Monitored drop folder</p>
                </div>
                <div className="bg-black/30 p-3 rounded-lg border border-white/[0.05]">
                  <p className="text-white/40 font-sans uppercase text-[10px]">Duplicates Quarantine</p>
                  <p className="text-purple-300 mt-1">storage/duplicates/</p>
                  <p className="text-white/30 text-[11px] font-sans mt-1">SHA-256 collision storage</p>
                </div>
                <div className="bg-black/30 p-3 rounded-lg border border-white/[0.05]">
                  <p className="text-white/40 font-sans uppercase text-[10px]">Organized Target</p>
                  <p className="text-amber-300 mt-1">storage/organized/</p>
                  <p className="text-white/30 text-[11px] font-sans mt-1">Categorized subdirectories</p>
                </div>
              </div>
            </div>

            {/* ── Automation Rules & Thresholds ──────────────────────────── */}
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-indigo-400" />
                Deterministic Automation Thresholds & Policies
              </h3>
              <div className="divide-y divide-white/[0.06] text-xs">
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-white/70">Maximum Ingest File Size</span>
                  <span className="font-mono text-white/90 font-medium">25 MB (26,214,400 bytes)</span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-white/70">Deduplication Method</span>
                  <span className="font-mono text-white/90 font-medium">SHA-256 Cryptographic Hash</span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-white/70">Confidence Threshold for Auto-Approval</span>
                  <span className="font-mono text-emerald-400 font-medium">≥ 0.60 (60%)</span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-white/70">Review Required Trigger</span>
                  <span className="font-mono text-amber-400 font-medium">Score &lt; 0.60 or Missing Required Schema Fields</span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-white/70">Supported File Types</span>
                  <span className="font-mono text-white/90 font-medium">PDF, DOCX, TXT, PNG, JPG, JPEG, TIFF</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
