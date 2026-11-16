"use client";

/**
 * PARASITE — Login & Registration View
 * =====================================
 * Complete authentication screen supporting login, new user registration,
 * session persistence, and one-click demo credentials for viva presentations.
 */

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Zap, Lock, Mail, User as UserIcon, ArrowRight, CheckCircle2, AlertCircle, ShieldCheck } from "lucide-react";
import { useAuth } from "@/lib/auth-context";

export default function LoginPage() {
  const router = useRouter();
  const { user, login, register, loading } = useAuth();

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // If already logged in, redirect immediately to dashboard
  useEffect(() => {
    if (user) {
      router.replace("/");
    }
  }, [user, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === "signin") {
        if (!email.trim() || !password) {
          setError("Please enter both email and password.");
          setSubmitting(false);
          return;
        }
        await login({ email: email.trim(), password });
      } else {
        if (!displayName.trim() || !email.trim() || !password) {
          setError("All fields are required.");
          setSubmitting(false);
          return;
        }
        if (password.length < 6) {
          setError("Password must be at least 6 characters.");
          setSubmitting(false);
          return;
        }
        await register({
          display_name: displayName.trim(),
          email: email.trim(),
          password,
        });
      }
      router.push("/");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Authentication failed.";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleFillDemo = () => {
    setMode("signin");
    setEmail("parth@parasite.local");
    setPassword("password123");
    setError(null);
  };

  return (
    <div className="flex min-h-screen w-full flex-col justify-center bg-[#0a0a0c] px-4 py-12 sm:px-6 lg:px-8">
      {/* Background ambient lighting */}
      <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
        <div className="h-[400px] w-[500px] rounded-full bg-indigo-600/10 blur-[120px]" />
      </div>

      <div className="relative z-10 sm:mx-auto sm:w-full sm:max-w-md">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 shadow-lg shadow-indigo-600/30 ring-1 ring-white/20">
            <Zap className="h-6 w-6 text-white" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-wider text-white">PARASITE</h1>
          <p className="mt-1 text-xs text-white/50">
            Process Automation & Recognition System for Intelligent Task Execution
          </p>
        </div>

        {/* Authentication Card */}
        <div className="mt-8 rounded-2xl border border-white/[0.08] bg-[#0f0f13] p-8 shadow-2xl backdrop-blur-xl">
          {/* Mode Switcher Tabs */}
          <div className="mb-6 flex rounded-lg bg-white/[0.04] p-1 ring-1 ring-white/[0.05]">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setError(null);
              }}
              className={`flex-1 rounded-md py-2 text-xs font-semibold transition-all ${
                mode === "signin"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-white/60 hover:text-white"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError(null);
              }}
              className={`flex-1 rounded-md py-2 text-xs font-semibold transition-all ${
                mode === "signup"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-white/60 hover:text-white"
              }`}
            >
              Create Account
            </button>
          </div>

          {/* Error Banner */}
          {error && (
            <div className="mb-5 flex items-start gap-3 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-300">
              <AlertCircle className="h-4 w-4 flex-shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "signup" && (
              <div>
                <label className="block text-xs font-medium text-white/70">
                  Full Name / Display Name
                </label>
                <div className="relative mt-1.5">
                  <UserIcon className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-white/30" />
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Parth Goyal"
                    className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] py-2.5 pl-10 pr-3 text-sm text-white placeholder-white/30 transition-colors focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-white/70">
                Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-white/30" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. parth@parasite.local"
                  className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] py-2.5 pl-10 pr-3 text-sm text-white placeholder-white/30 transition-colors focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-white/70">
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-white/30" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] py-2.5 pl-10 pr-3 text-sm text-white placeholder-white/30 transition-colors focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition-all hover:bg-indigo-500 active:scale-[0.99] disabled:opacity-50"
            >
              {submitting ? (
                <span>Authenticating…</span>
              ) : (
                <>
                  <span>{mode === "signin" ? "Sign In to Workspace" : "Create Account"}</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {/* Quick Demo Fill for Viva Examiners */}
          <div className="mt-6 border-t border-white/[0.08] pt-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-white/40 uppercase tracking-wider">
                Viva Demonstration
              </span>
              <span className="flex items-center gap-1 text-[11px] text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Ready</span>
              </span>
            </div>
            <button
              type="button"
              onClick={handleFillDemo}
              className="mt-2.5 flex w-full items-center justify-between rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-2 text-xs font-medium text-indigo-300 transition-all hover:bg-indigo-500/20 active:scale-[0.99]"
            >
              <div className="flex items-center gap-2">
                <span className="text-amber-400">⚡</span>
                <span className="font-semibold">Fill Demo Account</span>
                <span className="text-white/40">(Parth Goyal)</span>
              </div>
              <span className="text-[10px] text-white/50">Auto-fill & Click Sign In</span>
            </button>
          </div>
        </div>

        {/* System Architecture Footnote */}
        <p className="mt-6 text-center text-[11px] text-white/30">
          Secured with Argon2/Bcrypt password hashing & JWT bearer token sessions.
        </p>
      </div>
    </div>
  );
}
