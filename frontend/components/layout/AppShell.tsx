"use client";

/**
 * PARASITE — Application Shell & Authentication Guard
 * ====================================================
 * Intercepts routes, manages login redirects, and provides the
 * responsive sidebar and top shell for all authenticated pages.
 */

import React, { Suspense, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Zap } from "lucide-react";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import { Sidebar } from "@/components/layout/Sidebar";

function AuthGuardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isInitialized, loading } = useAuth();

  const isLoginPage = pathname === "/login";

  useEffect(() => {
    if (isInitialized && !user && !isLoginPage) {
      router.replace("/login");
    }
  }, [isInitialized, user, isLoginPage, router]);

  // If on /login, render directly without the sidebar shell
  if (isLoginPage) {
    return <>{children}</>;
  }

  // Loading state while verifying JWT token with PostgreSQL backend
  if (!isInitialized || loading) {
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[#0a0a0c]">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 shadow-lg shadow-indigo-600/30 animate-pulse">
          <Zap className="h-6 w-6 text-white" />
        </div>
        <p className="mt-4 text-xs font-semibold tracking-wider text-white">PARASITE</p>
        <p className="mt-1 text-[11px] text-white/40">Verifying session…</p>
      </div>
    );
  }

  // If unauthenticated on a protected page, wait for redirect
  if (!user) {
    return null;
  }

  // Authenticated application shell
  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <main className="flex-1 overflow-y-auto" id="main-content">
        {children}
      </main>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <Suspense fallback={<div className="min-h-screen bg-[#0a0a0c]" />}>
        <AuthGuardShell>{children}</AuthGuardShell>
      </Suspense>
    </AuthProvider>
  );
}
