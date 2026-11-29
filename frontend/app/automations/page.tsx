/**
 * PARASITE — Automations Redirect
 * =================================
 * Redirects legacy /automations URL to the new /workflows page.
 */

"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";

export default function AutomationsRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/workflows");
  }, [router]);

  return (
    <div className="flex h-screen items-center justify-center">
      <LoadingSpinner label="Redirecting to Workflows…" />
    </div>
  );
}
