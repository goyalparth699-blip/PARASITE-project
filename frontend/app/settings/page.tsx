/**
 * PARASITE — Settings Placeholder Page (/settings)
 * ===================================================
 * Honest placeholder for Phase 4 settings.
 */

import type { Metadata } from "next";
import { Settings } from "lucide-react";
import { TopBar } from "@/components/layout/TopBar";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <div className="flex flex-col">
      <TopBar
        title="Settings"
        subtitle="Application configuration and preferences"
      />
      <div className="flex flex-col items-center justify-center py-32 text-center px-6">
        <div className="mb-6 rounded-2xl bg-white/[0.04] p-6 ring-1 ring-white/[0.08]">
          <Settings className="h-12 w-12 text-white/20" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-semibold text-white/60">
          Settings — Phase 4
        </h2>
        <p className="mt-3 max-w-md text-sm text-white/30">
          Application configuration, user preferences, security controls, and
          integration settings will be available in Phase 4.
        </p>
        <span className="mt-6 rounded-full border border-white/[0.08] bg-white/[0.04] px-4 py-1.5 text-xs text-white/20 uppercase tracking-widest">
          Coming in Phase 4
        </span>
      </div>
    </div>
  );
}
