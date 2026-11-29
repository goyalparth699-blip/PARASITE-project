"use client";

/**
 * PARASITE — Login & Registration View
 * =====================================
 * Complete authentication screen supporting:
 * - Email/password login and registration
 * - Google OAuth sign-in (real integration)
 * - Apple Sign In (real integration)
 * - Password visibility toggle
 * - Session persistence
 * - Demo credentials auto-fill for viva presentations
 * - OAuth token handler for redirect callbacks
 */

import React, { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Zap,
  Lock,
  Mail,
  User as UserIcon,
  ArrowRight,
  AlertCircle,
  ShieldCheck,
  Eye,
  EyeOff,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { setStoredToken, getCurrentUser, getOAuthProviders } from "@/lib/api";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, login, register, loading } = useAuth();

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [oauthProviders, setOauthProviders] = useState<{ google: boolean; apple: boolean }>({
    google: true,
    apple: false,
  });

  useEffect(() => {
    getOAuthProviders()
      .then((res) => setOauthProviders(res))
      .catch(() => {
        // Keep defaults if backend unreachable
      });
  }, []);

  // Handle OAuth callback redirect — token is passed via URL fragment (or query fallback)
  useEffect(() => {
    const hashRaw =
      typeof window !== "undefined" && window.location.hash.startsWith("#")
        ? window.location.hash.slice(1)
        : "";
    const hashParams = new URLSearchParams(hashRaw);
    const oauthToken =
      hashParams.get("oauth_token") ?? searchParams.get("oauth_token");
    const oauthProvider =
      hashParams.get("oauth_provider") ?? searchParams.get("oauth_provider");

    if (oauthToken) {
      setOauthLoading(true);
      if (typeof window !== "undefined" && window.location.hash) {
        window.history.replaceState(null, "", window.location.pathname);
      }
      // Store the token and fetch user profile
      setStoredToken(oauthToken);
      getCurrentUser()
        .then(() => {
          // Force full page reload to pick up new auth state
          window.location.href = "/";
        })
        .catch(() => {
          setStoredToken(null);
          setError(
            `${oauthProvider ? oauthProvider.charAt(0).toUpperCase() + oauthProvider.slice(1) : "OAuth"} sign-in failed. Please try again.`
          );
          setOauthLoading(false);
          // Clean URL
          router.replace("/login");
        });
    }
  }, [searchParams, router]);

  // If already logged in, redirect immediately to dashboard
  useEffect(() => {
    if (user && !oauthLoading) {
      router.replace("/");
    }
  }, [user, router, oauthLoading]);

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
        if (password !== confirmPassword) {
          setError("Passwords do not match.");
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

  const handleGoogleSignIn = () => {
    setError(null);
    // Redirect to backend Google OAuth endpoint
    window.location.href = `${API_BASE_URL}/api/auth/google/login`;
  };

  const handleAppleSignIn = () => {
    setError(null);
    // Redirect to backend Apple OAuth endpoint
    window.location.href = `${API_BASE_URL}/api/auth/apple/login`;
  };

  const handleFillDemo = () => {
    setMode("signin");
    setEmail("parth@parasite.local");
    setPassword("password123");
    setError(null);
  };

  if (oauthLoading) {
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[#0a0a0c]">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 shadow-lg shadow-indigo-600/30 ring-1 ring-white/20 animate-pulse">
          <Zap className="h-6 w-6 text-white" />
        </div>
        <p className="mt-4 text-sm text-white/60">Completing sign-in…</p>
      </div>
    );
  }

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

          {/* OAuth Buttons */}
          <div className="mb-5 space-y-2.5">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={!oauthProviders.google}
              title={
                oauthProviders.google
                  ? "Sign in with Google"
                  : "Google OAuth credentials not configured"
              }
              className="flex w-full items-center justify-center gap-3 rounded-lg border border-white/[0.1] bg-white/[0.04] py-2.5 text-sm font-medium text-white/90 transition-all hover:bg-white/[0.08] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24">
                <path
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                  fill="#4285F4"
                />
                <path
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  fill="#34A853"
                />
                <path
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  fill="#FBBC05"
                />
                <path
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  fill="#EA4335"
                />
              </svg>
              <span>Continue with Google</span>
            </button>

            <button
              type="button"
              onClick={handleAppleSignIn}
              disabled={!oauthProviders.apple}
              title={
                oauthProviders.apple
                  ? "Sign in with Apple"
                  : "Requires Apple Developer credentials & HTTPS callback domain"
              }
              className="flex w-full items-center justify-center gap-3 rounded-lg border border-white/[0.1] bg-white/[0.04] py-2.5 text-sm font-medium text-white/90 transition-all hover:bg-white/[0.08] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                <path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
              </svg>
              <span>
                {oauthProviders.apple
                  ? "Continue with Apple"
                  : "Apple Sign In (Developer Config Required)"}
              </span>
            </button>
          </div>

          {/* Divider */}
          <div className="mb-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-white/[0.08]" />
            <span className="text-[11px] font-medium text-white/30 uppercase tracking-widest">
              or
            </span>
            <div className="h-px flex-1 bg-white/[0.08]" />
          </div>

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
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] py-2.5 pl-10 pr-10 text-sm text-white placeholder-white/30 transition-colors focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-3 text-white/30 hover:text-white/60 transition-colors"
                  tabIndex={-1}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {mode === "signup" && (
              <div>
                <label className="block text-xs font-medium text-white/70">
                  Confirm Password
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-white/30" />
                  <input
                    type={showConfirm ? "text" : "password"}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat your password"
                    className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] py-2.5 pl-10 pr-10 text-sm text-white placeholder-white/30 transition-colors focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm(!showConfirm)}
                    className="absolute right-3 top-3 text-white/30 hover:text-white/60 transition-colors"
                    tabIndex={-1}
                    aria-label={showConfirm ? "Hide password" : "Show password"}
                  >
                    {showConfirm ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            )}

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
          Secured with Bcrypt password hashing, JWT bearer token sessions & OAuth 2.0 social sign-in.
        </p>
      </div>
    </div>
  );
}
