/**
 * PARASITE — Automations Placeholder Page (/automations)
 * =========================================================
 * Honest placeholder for Phase 2 automation workflows.
 * Does not present fake functionality.
 */

import type { Metadata } from "next";
import { Workflow } from "lucide-react";
import { TopBar } from "@/components/layout/TopBar";

export const metadata: Metadata = { title: "Automations" };

export default function AutomationsPage() {
  return (
    <div className="flex flex-col">
      <TopBar
        title="Automations"
        subtitle="Configurable trigger-condition-action workflows"
      />
      <div className="flex flex-col items-center justify-center py-32 text-center px-6">
        <div className="mb-6 rounded-2xl bg-white/[0.04] p-6 ring-1 ring-white/[0.08]">
          <Workflow className="h-12 w-12 text-white/20" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-semibold text-white/60">
          Automations — Phase 2
        </h2>
        <p className="mt-3 max-w-md text-sm text-white/30">
          Configurable trigger → condition → action workflows will be available
          in Phase 2. This will include automatic document detection, routing
          rules, and processing pipelines.
        </p>
        <span className="mt-6 rounded-full border border-white/[0.08] bg-white/[0.04] px-4 py-1.5 text-xs text-white/20 uppercase tracking-widest">
          Coming in Phase 2
        </span>
      </div>
    </div>
  );
}
