/**
 * PARASITE — Sidebar Navigation
 * ================================
 * Persistent sidebar with PARASITE branding and navigation links.
 * Phase 2+ sections are labeled with a "Coming Soon" badge.
 * Fully accessible with keyboard navigation and ARIA landmarks.
 */

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  FileText,
  Workflow,
  Activity,
  Settings,
  Zap,
} from "lucide-react";

interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  phase?: string; // If set, shows "Coming in PhaseX" badge
}

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/", icon: LayoutDashboard },
  { label: "Documents", href: "/documents", icon: FileText },
  {
    label: "Automations",
    href: "/automations",
    icon: Workflow,
    phase: "Phase 2",
  },
  {
    label: "Activity Logs",
    href: "/logs",
    icon: Activity,
    phase: "Phase 3",
  },
  {
    label: "Settings",
    href: "/settings",
    icon: Settings,
    phase: "Phase 4",
  },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside
      className="flex h-full w-64 flex-col border-r border-white/[0.08] bg-[#0d0d0f]"
      aria-label="Main navigation"
    >
      {/* ── Brand ─────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 border-b border-white/[0.08] px-5 py-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600">
          <Zap className="h-4 w-4 text-white" aria-hidden="true" />
        </div>
        <div>
          <p className="text-sm font-bold tracking-widest text-white">
            PARASITE
          </p>
          <p className="text-[10px] text-white/30">Document Automation</p>
        </div>
      </div>

      {/* ── Navigation ────────────────────────────────────────────────── */}
      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Sidebar">
        <ul className="space-y-0.5" role="list">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const isComingSoon = !!item.phase;

            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={[
                    "group flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-indigo-600/20 text-indigo-300"
                      : "text-white/50 hover:bg-white/[0.05] hover:text-white/80",
                    isComingSoon ? "cursor-default opacity-60" : "",
                  ].join(" ")}
                  onClick={isComingSoon ? (e) => e.preventDefault() : undefined}
                  tabIndex={isComingSoon ? -1 : 0}
                  aria-disabled={isComingSoon}
                >
                  <Icon
                    className={`h-4 w-4 flex-shrink-0 ${
                      isActive ? "text-indigo-400" : "text-white/40 group-hover:text-white/60"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="flex-1">{item.label}</span>
                  {isComingSoon && (
                    <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-white/30">
                      {item.phase}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* ── Footer ────────────────────────────────────────────────────── */}
      <div className="border-t border-white/[0.08] px-5 py-4">
        <p className="text-[10px] text-white/20">Phase 1 — Foundation</p>
        <p className="text-[10px] text-white/15">v1.0.0</p>
      </div>
    </aside>
  );
}
