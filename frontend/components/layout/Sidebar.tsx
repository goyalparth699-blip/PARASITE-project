/**
 * PARASITE — Sidebar Navigation
 * ================================
 * Persistent sidebar with PARASITE branding and navigation links.
 * All sections are fully interactive.
 */

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  FileText,
  MessageSquare,
  GitCompareArrows,
  FolderSync,
  Workflow,
  Activity,
  Settings,
  Zap,
  LogOut,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";

interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  badge?: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/", icon: LayoutDashboard },
  { label: "Documents", href: "/documents", icon: FileText },
  { label: "Assistant", href: "/assistant", icon: MessageSquare },
  { label: "Compare", href: "/compare", icon: GitCompareArrows },
  { label: "Processing", href: "/processing", icon: FolderSync },
  { label: "Workflows", href: "/workflows", icon: Workflow },
  { label: "Activity", href: "/logs", icon: Activity },
  { label: "Settings", href: "/settings", icon: Settings },
];

interface SidebarProps {
  onNavigate?: () => void;
}

export function Sidebar({ onNavigate }: SidebarProps = {}) {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  return (
    <aside
      className="flex h-full w-64 flex-col border-r border-white/[0.08] bg-[#0d0d0f]"
      aria-label="Main navigation"
    >
      {/* ── Brand ─────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 border-b border-white/[0.08] px-5 py-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 shadow-md shadow-indigo-600/30">
          <Zap className="h-4 w-4 text-white" aria-hidden="true" />
        </div>
        <div>
          <p className="text-sm font-bold tracking-widest text-white">
            PARASITE
          </p>
          <p className="text-[10px] text-white/40">Intelligent Document Automation</p>
        </div>
      </div>

      {/* ── Navigation ────────────────────────────────────────────────── */}
      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Sidebar">
        <ul className="space-y-1" role="list">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={isActive ? "page" : undefined}
                  className={[
                    "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-indigo-600/20 text-indigo-300 font-semibold ring-1 ring-indigo-500/30"
                      : "text-white/60 hover:bg-white/[0.05] hover:text-white",
                  ].join(" ")}
                >
                  <Icon
                    className={`h-4 w-4 flex-shrink-0 transition-colors ${
                      isActive ? "text-indigo-400" : "text-white/40 group-hover:text-white/80"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="flex-1">{item.label}</span>
                  {item.badge && (
                    <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] font-medium text-indigo-300">
                      {item.badge}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* ── User Account Pill ─────────────────────────────────────────── */}
      {user && (
        <div className="border-t border-white/[0.08] p-3">
          <div className="flex items-center gap-2.5 rounded-lg border border-white/[0.06] bg-white/[0.02] p-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-500/20 text-[11px] font-bold text-indigo-300">
              {user.display_name
                ? user.display_name
                    .split(" ")
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join("")
                    .toUpperCase()
                : "PG"}
            </div>
            <div className="flex-1 min-w-0">
              <p className="truncate text-xs font-semibold text-white">{user.display_name}</p>
              <p className="truncate text-[10px] text-white/40">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={logout}
              title="Sign Out"
              className="text-white/40 hover:text-red-400 p-1"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ── Footer ────────────────────────────────────────────────────── */}
      <div className="border-t border-white/[0.08] px-5 py-4">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <p className="text-xs font-medium text-white/80">Phase 5 — Active</p>
        </div>
        <p className="text-[10px] text-white/40 mt-1">
          80% Deterministic · 20% AI · Full Intelligence
        </p>
      </div>
    </aside>
  );
}
