/**
 * PARASITE — Top Header Bar
 * ==========================
 * Displays the current page title and a real-time API connection status dot.
 */

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { getHealth } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { NotificationBell } from "@/components/layout/NotificationBell";

interface TopBarProps {
  title: string;
  subtitle?: string;
}

type ConnectionStatus = "checking" | "connected" | "error";

export function TopBar({ title, subtitle }: TopBarProps) {
  const { user, logout } = useAuth();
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

  // Derive user initials (e.g. "Parth Goyal" -> "PG")
  const initials = user?.display_name
    ? user.display_name
        .split(" ")
        .map((n) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "PG";

  return (
    <header className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
      <div>
        <h1 className="text-lg font-semibold text-white">{title}</h1>
        {subtitle && (
          <p className="text-xs text-white/40">{subtitle}</p>
        )}
      </div>

      <div className="flex items-center gap-3">
        {/* Notifications */}
        {user && <NotificationBell />}

        {/* Backend health status indicator */}
        <div className="flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5">
          <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden="true" />
          <span className="text-xs text-white/40">{label}</span>
        </div>

        {/* User Account Info & Logout */}
        {user && (
          <div className="flex items-center gap-2 border-l border-white/[0.08] pl-3">
            <Link
              href="/settings"
              title="Go to Account Settings"
              className="group flex items-center gap-2.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 transition-all hover:bg-white/[0.06] hover:border-white/[0.15]"
            >
              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-500/20 text-[10px] font-bold text-indigo-300">
                {initials}
              </div>
              <div className="hidden sm:block text-left">
                <p className="text-xs font-medium text-white group-hover:text-indigo-200 leading-none">
                  {user.display_name}
                </p>
                <p className="text-[10px] text-white/40 leading-none mt-1">
                  {user.email}
                </p>
              </div>
            </Link>

            <button
              type="button"
              onClick={logout}
              title="Sign Out"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-white/40 transition-colors hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-400"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
