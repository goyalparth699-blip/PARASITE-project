/**
 * PARASITE — Activity Logs Placeholder Page (/logs)
 * ====================================================
 * Honest placeholder for Phase 3 audit logs.
 */

import type { Metadata } from "next";
import { Activity } from "lucide-react";
import { TopBar } from "@/components/layout/TopBar";

export const metadata: Metadata = { title: "Activity Logs" };

export default function LogsPage() {
  return (
    <div className="flex flex-col">
      <TopBar
        title="Activity Logs"
        subtitle="Audit trail and processing history"
      />
      <div className="flex flex-col items-center justify-center py-32 text-center px-6">
        <div className="mb-6 rounded-2xl bg-white/[0.04] p-6 ring-1 ring-white/[0.08]">
          <Activity className="h-12 w-12 text-white/20" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-semibold text-white/60">
          Activity Logs — Phase 3
        </h2>
        <p className="mt-3 max-w-md text-sm text-white/30">
          A comprehensive audit trail, processing history, and event timeline
          will be available in Phase 3.
        </p>
        <span className="mt-6 rounded-full border border-white/[0.08] bg-white/[0.04] px-4 py-1.5 text-xs text-white/20 uppercase tracking-widest">
          Coming in Phase 3
        </span>
      </div>
    </div>
  );
}
