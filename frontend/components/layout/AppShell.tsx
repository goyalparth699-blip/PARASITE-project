"use client";

/**
 * PARASITE — Application Shell & Authentication Guard
 * ====================================================
 * Intercepts routes, manages login redirects, and provides the
 * responsive sidebar and top shell for all authenticated pages.
 */

import React, { Suspense, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Menu, X, Zap } from "lucide-react";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import { Sidebar } from "@/components/layout/Sidebar";

function AuthGuardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isInitialized, loading } = useAuth();
  const [openedAtPath, setOpenedAtPath] = useState<string | null>(null);
  const mobileMenuOpen = openedAtPath === pathname;
  const setMobileMenuOpen = (open: boolean) => {
    setOpenedAtPath(open ? pathname : null);
  };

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
    <div className="flex h-screen overflow-hidden bg-[#0a0a0c]">
      {/* Desktop persistent sidebar */}
      <div className="hidden lg:flex lg:shrink-0">
        <Sidebar />
      </div>

      {/* Mobile slide-over sidebar drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex h-full">
            <Sidebar onNavigate={() => setMobileMenuOpen(false)} />
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="ml-2 mt-3 flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#0d0d0f] text-white/70 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Mobile header bar */}
        <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#0d0d0f] px-4 py-2.5 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-xs font-medium text-white/80 hover:bg-white/[0.06]"
          >
            <Menu className="h-4 w-4 text-indigo-400" />
            <span>Menu</span>
          </button>
          <span className="text-xs font-bold tracking-widest text-white">PARASITE</span>
          <span className="text-[10px] text-emerald-400 font-medium">Phase 5</span>
        </div>

        <main className="flex-1 overflow-y-auto" id="main-content">
          {children}
        </main>
      </div>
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
