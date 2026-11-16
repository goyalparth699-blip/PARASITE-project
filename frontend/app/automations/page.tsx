/**
 * PARASITE — Automations Redirect
 * =================================
 * Redirects legacy /automations URL to the redesigned /processing workspace.
 */

"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";

export default function AutomationsRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/processing");
  }, [router]);

  return (
    <div className="flex h-screen items-center justify-center">
      <LoadingSpinner label="Redirecting to Processing Workspace…" />
    </div>
  );
}
