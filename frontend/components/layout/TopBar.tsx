/**
 * PARASITE — Top Header Bar
 * ==========================
 * Displays the current page title and a real-time API connection status dot.
 */

"use client";

import { useEffect, useState } from "react";
import { getHealth } from "@/lib/api";

interface TopBarProps {
  title: string;
  subtitle?: string;
}

type ConnectionStatus = "checking" | "connected" | "error";

export function TopBar({ title, subtitle }: TopBarProps) {
  const [connStatus, setConnStatus] = useState<ConnectionStatus>("checking");

  useEffect(() => {
    getHealth()
      .then(() => setConnStatus("connected"))
      .catch(() => setConnStatus("error"));
  }, []);

  const statusMap: Record<
    ConnectionStatus,
    { dot: string; label: string }
  > = {
    checking: { dot: "bg-yellow-400 animate-pulse", label: "Connecting…" },
    connected: { dot: "bg-emerald-400", label: "API connected" },
    error: { dot: "bg-red-400", label: "API unreachable" },
  };

  const { dot, label } = statusMap[connStatus];

  return (
    <header className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
      <div>
        <h1 className="text-lg font-semibold text-white">{title}</h1>
        {subtitle && (
          <p className="text-xs text-white/40">{subtitle}</p>
        )}
      </div>
      <div className="flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5">
        <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden="true" />
        <span className="text-xs text-white/40">{label}</span>
      </div>
    </header>
  );
}
