/**
 * PARASITE — User Preferences & System Settings (/settings)
 * ==========================================================
 * Real PostgreSQL-backed user preferences & system diagnostics:
 * - General: Display Name, Default Library View, Date Format
 * - Documents: Default Sort Field, Sort Order, Initial Status Filter
 * - Processing: Auto-process, Deduplication, OCR, AI, Confidence Threshold slider
 * - Folders: Default incoming & organized directories
 * - Notifications: Alerts for success, failure, duplicate, review
 * - Privacy & Local AI: 100% offline local execution guarantee
 * - System Diagnostics: FastAPI, PostgreSQL, Ollama, Tesseract health indicators
 */

"use client";

import { useEffect, useState } from "react";
import {
  Settings,
  Server,
  Database,
  Bot,
  Eye,
  Folder,
  ShieldCheck,
  CheckCircle2,
  RefreshCw,
  Save,
  RotateCcw,
  Sliders,
  Bell,
  Lock,
  User,
  LayoutGrid,
  Check,
  X,
  SlidersHorizontal,
} from "lucide-react";

import {
  getHealth,
  getDiagnostics,
  getUserSettings,
  updateUserSettings,
  resetUserSettings,
  ApiError,
} from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { TopBar } from "@/components/layout/TopBar";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import type { UserSettings } from "@/types";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export default function SettingsPage() {
  const { user, updateProfile, changePassword, logout } = useAuth();
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [health, setHealth] = useState<{
    status: string;
    service: string;
    version: string;
    timestamp: string;
  } | null>(null);

  // Diagnostics state for individual service checks
  const [diagnostics, setDiagnostics] = useState<{
    status: string;
    timestamp: string;
    services: Array<{ name: string; status: string; detail: string | null }>;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  // Active sub-navigation tab
  const [activeTab, setActiveTab] = useState<
    "account" | "preferences" | "pipeline" | "privacy" | "diagnostics"
  >("account");

  // Account tab states
  const [displayName, setDisplayName] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwSaving, setPwSaving] = useState(false);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.display_name) {
      setDisplayName(user.display_name);
    }
  }, [user]);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [settingsData, healthData, diagData] = await Promise.all([
        getUserSettings(),
        getHealth().catch(() => null),
        getDiagnostics().catch(() => null),
      ]);
      setSettings(settingsData);
      setHealth(healthData);
      setDiagnostics(diagData);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load preferences."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Notice auto-dismiss
  useEffect(() => {
    if (saveNotice) {
      const timer = setTimeout(() => setSaveNotice(null), 3500);
      return () => clearTimeout(timer);
    }
  }, [saveNotice]);

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!settings) return;

    setSaving(true);
    setError(null);
    try {
      const updated = await updateUserSettings(settings);
      setSettings(updated);
      setSaveNotice("Preferences saved successfully to database.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save preferences."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setProfileSaving(true);
    setProfileError(null);
    setProfileSuccess(null);
    try {
      await updateProfile(displayName.trim());
      setProfileSuccess("Display name updated successfully.");
    } catch (err: unknown) {
      setProfileError(
        err instanceof Error ? err.message : "Failed to update profile."
      );
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(null);
    if (!currentPassword) {
      setPwError("Current password is required.");
      return;
    }
    if (newPassword.length < 6) {
      setPwError("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError("New password and confirmation do not match.");
      return;
    }
    setPwSaving(true);
    try {
      const res = await changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setPwSuccess(res.message || "Password updated successfully.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: unknown) {
      setPwError(
        err instanceof Error ? err.message : "Failed to change password."
      );
    } finally {
      setPwSaving(false);
    }
  };

  const handleReset = async () => {
    if (!confirm("Reset all settings to default values?")) return;
    setSaving(true);
    try {
      const defaults = await resetUserSettings();
      setSettings(defaults);
      setSaveNotice("Settings reset to defaults.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to reset settings."
      );
    } finally {
      setSaving(false);
    }
  };

  const updateSetting = <K extends keyof UserSettings>(
    key: K,
    val: UserSettings[K]
  ) => {
    if (!settings) return;
    setSettings({ ...settings, [key]: val });
  };

  return (
    <div className="flex flex-col">
      <TopBar
        title="Settings"
        subtitle="Personalize PARASITE and configure document processing rules"
      />

      <div className="flex-1 p-6 max-w-5xl space-y-6">
        {/* Notice alert */}
        {saveNotice && (
          <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>{saveNotice}</span>
            </div>
            <button
              onClick={() => setSaveNotice(null)}
              className="hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Header Action Bar */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          {/* Subtabs */}
          <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] p-1">
            <button
              type="button"
              onClick={() => setActiveTab("account")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === "account"
                  ? "bg-indigo-600 text-white"
                  : "text-white/60 hover:text-white"
              }`}
            >
              Account & Security
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("preferences")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === "preferences"
                  ? "bg-indigo-600 text-white"
                  : "text-white/60 hover:text-white"
              }`}
            >
              General & Library
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("pipeline")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === "pipeline"
                  ? "bg-indigo-600 text-white"
                  : "text-white/60 hover:text-white"
              }`}
            >
              Pipeline & Rules
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("privacy")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === "privacy"
                  ? "bg-indigo-600 text-white"
                  : "text-white/60 hover:text-white"
              }`}
            >
              Privacy & Local AI
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("diagnostics")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === "diagnostics"
                  ? "bg-indigo-600 text-white"
                  : "text-white/60 hover:text-white"
              }`}
            >
              Diagnostics
            </button>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-white/60 hover:bg-white/[0.06] hover:text-white transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Defaults
            </button>

            <button
              type="button"
              onClick={() => handleSave()}
              disabled={saving || !settings}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-indigo-500 transition-colors disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Saving…" : "Save Preferences"}
            </button>
          </div>
        </div>

        {/* Loading state */}
        {loading && (
          <div className="flex justify-center py-20">
            <LoadingSpinner label="Loading user preferences…" />
          </div>
        )}

        {/* Error state */}
        {!loading && error && (
          <ErrorAlert
            message="Settings alert"
            detail={error}
            onRetry={fetchData}
          />
        )}

        {/* Settings Content */}
        {!loading && !error && settings && (
          <div className="space-y-6">
            {/* ── Tab 0: Account & Security ─────────────────────────── */}
            {activeTab === "account" && (
              <div className="space-y-6">
                {/* Profile Card */}
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                      <User className="h-4 w-4 text-indigo-400" />
                      Account Profile
                    </h3>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                      <Check className="h-3 w-3" />
                      Authenticated Session
                    </span>
                  </div>

                  {profileSuccess && (
                    <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      <span>{profileSuccess}</span>
                    </div>
                  )}

                  {profileError && (
                    <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                      <X className="h-4 w-4 shrink-0 text-red-400" />
                      <span>{profileError}</span>
                    </div>
                  )}

                  <form onSubmit={handleUpdateProfile} className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="text-xs font-medium text-white/70 block mb-1">
                          Display Name
                        </label>
                        <input
                          type="text"
                          required
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Your full name"
                          className="w-full rounded-lg border border-white/[0.08] bg-black/40 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-medium text-white/70 block mb-1">
                          Email Address (Read-Only)
                        </label>
                        <input
                          type="email"
                          disabled
                          value={user?.email || ""}
                          className="w-full rounded-lg border border-white/[0.05] bg-white/[0.02] px-3 py-2 text-xs text-white/50 cursor-not-allowed"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={profileSaving}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 transition-colors disabled:opacity-50"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {profileSaving ? "Saving…" : "Update Display Name"}
                      </button>
                    </div>
                  </form>
                </div>

                {/* Password & Security Card */}
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                    <Lock className="h-4 w-4 text-indigo-400" />
                    Change Account Password
                  </h3>
                  <p className="text-xs text-white/40">
                    Verify your current password to set a new password. Minimum 6 characters.
                  </p>

                  {pwSuccess && (
                    <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      <span>{pwSuccess}</span>
                    </div>
                  )}

                  {pwError && (
                    <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                      <X className="h-4 w-4 shrink-0 text-red-400" />
                      <span>{pwError}</span>
                    </div>
                  )}

                  <form onSubmit={handleChangePassword} className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div>
                        <label className="text-xs font-medium text-white/70 block mb-1">
                          Current Password
                        </label>
                        <input
                          type="password"
                          required
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full rounded-lg border border-white/[0.08] bg-black/40 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-medium text-white/70 block mb-1">
                          New Password
                        </label>
                        <input
                          type="password"
                          required
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Min 6 characters"
                          className="w-full rounded-lg border border-white/[0.08] bg-black/40 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-medium text-white/70 block mb-1">
                          Confirm New Password
                        </label>
                        <input
                          type="password"
                          required
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Repeat new password"
                          className="w-full rounded-lg border border-white/[0.08] bg-black/40 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={pwSaving}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-3.5 py-1.5 text-xs font-medium text-indigo-300 hover:bg-indigo-500/20 transition-colors disabled:opacity-50"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        {pwSaving ? "Verifying…" : "Update Password"}
                      </button>
                    </div>
                  </form>
                </div>

                {/* Session & Sign Out Card */}
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-400" />
                    Session & Sign Out
                  </h3>
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-lg border border-white/[0.06] bg-black/20 p-4">
                    <div>
                      <p className="text-xs font-medium text-white">Active Session Token</p>
                      <p className="text-[11px] text-white/40 mt-0.5">
                        Authenticated as <span className="text-indigo-300 font-mono">{user?.email}</span> via JWT (HS256)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={logout}
                      className="inline-flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-400 hover:bg-red-500/20 transition-colors"
                    >
                      <span>Sign Out of PARASITE</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ── Tab 1: General & Library Preferences ────────────────── */}
            {activeTab === "preferences" && (
              <div className="space-y-6">
                {/* General Card */}
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                    <User className="h-4 w-4 text-indigo-400" />
                    General Profile & Presentation
                  </h3>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="text-xs font-medium text-white/70 block mb-1">
                        User Display Name
                      </label>
                      <input
                        type="text"
                        value={settings.user_display_name}
                        onChange={(e) =>
                          updateSetting("user_display_name", e.target.value)
                        }
                        className="w-full rounded-lg border border-white/[0.08] bg-black/40 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-medium text-white/70 block mb-1">
                        Default Documents View
                      </label>
                      <select
                        value={settings.default_view}
                        onChange={(e) =>
                          updateSetting(
                            "default_view",
                            e.target.value as "table" | "cards"
                          )
                        }
                        className="w-full rounded-lg border border-white/[0.08] bg-[#161722] px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="table">Table View (Detailed rows)</option>
                        <option value="cards">Cards Grid (Visual cards)</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-medium text-white/70 block mb-1">
                        Date & Time Format
                      </label>
                      <select
                        value={settings.date_format}
                        onChange={(e) =>
                          updateSetting("date_format", e.target.value)
                        }
                        className="w-full rounded-lg border border-white/[0.08] bg-[#161722] px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="locale">Locale Standard (e.g. 16 Nov 2026, 14:30)</option>
                        <option value="iso">ISO 8601 (YYYY-MM-DD HH:mm:ss)</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-medium text-white/70 block mb-1">
                        Interface Theme
                      </label>
                      <select
                        value={settings.theme}
                        onChange={(e) => updateSetting("theme", e.target.value)}
                        className="w-full rounded-lg border border-white/[0.08] bg-[#161722] px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="dark">Dark Theme (PARASITE Default)</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Library Sorting Defaults Card */}
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4 text-indigo-400" />
                    Library Sorting & Filtering Defaults
                  </h3>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="text-xs font-medium text-white/70 block mb-1">
                        Default Sort Field
                      </label>
                      <select
                        value={settings.default_sort_field}
                        onChange={(e) =>
                          updateSetting("default_sort_field", e.target.value)
                        }
                        className="w-full rounded-lg border border-white/[0.08] bg-[#161722] px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="created_at">Date Added (Created)</option>
                        <option value="original_filename">Filename</option>
                        <option value="document_type">Document Type</option>
                        <option value="file_size_bytes">File Size</option>
                        <option value="status">Status</option>
                        <option value="confidence_score">AI Confidence</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-medium text-white/70 block mb-1">
                        Default Sort Direction
                      </label>
                      <select
                        value={settings.default_sort_order}
                        onChange={(e) =>
                          updateSetting(
                            "default_sort_order",
                            e.target.value as "asc" | "desc"
                          )
                        }
                        className="w-full rounded-lg border border-white/[0.08] bg-[#161722] px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="desc">Descending (Newest first)</option>
                        <option value="asc">Ascending (Oldest first)</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-medium text-white/70 block mb-1">
                        Default Status Filter
                      </label>
                      <select
                        value={settings.default_status_filter}
                        onChange={(e) =>
                          updateSetting("default_status_filter", e.target.value)
                        }
                        className="w-full rounded-lg border border-white/[0.08] bg-[#161722] px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="">All Statuses</option>
                        <option value="processed">Processed only</option>
                        <option value="review_required">Review Required only</option>
                        <option value="duplicate">Duplicates only</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Notifications Card */}
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                    <Bell className="h-4 w-4 text-indigo-400" />
                    In-App Alerts & Activity Notifications
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <label className="flex items-center gap-2.5 cursor-pointer rounded-lg border border-white/[0.04] bg-white/[0.01] p-3 hover:bg-white/[0.03]">
                      <input
                        type="checkbox"
                        checked={settings.notification_on_success}
                        onChange={(e) =>
                          updateSetting("notification_on_success", e.target.checked)
                        }
                        className="rounded border-white/20 bg-white/10 text-indigo-600 focus:ring-0"
                      />
                      <div>
                        <p className="text-white/80 font-medium">Processing Success Alerts</p>
                        <p className="text-white/40 text-[11px]">Notify when documents finish ingestion</p>
                      </div>
                    </label>

                    <label className="flex items-center gap-2.5 cursor-pointer rounded-lg border border-white/[0.04] bg-white/[0.01] p-3 hover:bg-white/[0.03]">
                      <input
                        type="checkbox"
                        checked={settings.notification_on_failure}
                        onChange={(e) =>
                          updateSetting("notification_on_failure", e.target.checked)
                        }
                        className="rounded border-white/20 bg-white/10 text-indigo-600 focus:ring-0"
                      />
                      <div>
                        <p className="text-white/80 font-medium">Pipeline Error Alerts</p>
                        <p className="text-white/40 text-[11px]">Notify when validation or extraction fails</p>
                      </div>
                    </label>

                    <label className="flex items-center gap-2.5 cursor-pointer rounded-lg border border-white/[0.04] bg-white/[0.01] p-3 hover:bg-white/[0.03]">
                      <input
                        type="checkbox"
                        checked={settings.notification_on_duplicate}
                        onChange={(e) =>
                          updateSetting("notification_on_duplicate", e.target.checked)
                        }
                        className="rounded border-white/20 bg-white/10 text-indigo-600 focus:ring-0"
                      />
                      <div>
                        <p className="text-white/80 font-medium">Duplicate File Detections</p>
                        <p className="text-white/40 text-[11px]">Alert on SHA-256 duplicate quarantine</p>
                      </div>
                    </label>

                    <label className="flex items-center gap-2.5 cursor-pointer rounded-lg border border-white/[0.04] bg-white/[0.01] p-3 hover:bg-white/[0.03]">
                      <input
                        type="checkbox"
                        checked={settings.notification_on_review}
                        onChange={(e) =>
                          updateSetting("notification_on_review", e.target.checked)
                        }
                        className="rounded border-white/20 bg-white/10 text-indigo-600 focus:ring-0"
                      />
                      <div>
                        <p className="text-white/80 font-medium">Review Queue Alerts</p>
                        <p className="text-white/40 text-[11px]">Alert when confidence falls below threshold</p>
                      </div>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* ── Tab 2: Pipeline Execution & Thresholds ──────────────── */}
            {activeTab === "pipeline" && (
              <div className="space-y-6">
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                    <Sliders className="h-4 w-4 text-indigo-400" />
                    Automation Pipeline Switches
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <label className="flex items-start gap-3 rounded-lg border border-white/[0.04] bg-white/[0.01] p-3.5 hover:bg-white/[0.03] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.auto_process}
                        onChange={(e) =>
                          updateSetting("auto_process", e.target.checked)
                        }
                        className="mt-0.5 rounded border-white/20 bg-white/10 text-indigo-600 focus:ring-0"
                      />
                      <div>
                        <p className="text-white/90 font-medium">Automatic Pipeline Ingestion</p>
                        <p className="text-white/40 text-[11px] mt-0.5">
                          Immediately execute extraction pipeline when files land in intake folders
                        </p>
                      </div>
                    </label>

                    <label className="flex items-start gap-3 rounded-lg border border-white/[0.04] bg-white/[0.01] p-3.5 hover:bg-white/[0.03] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.detect_duplicates}
                        onChange={(e) =>
                          updateSetting("detect_duplicates", e.target.checked)
                        }
                        className="mt-0.5 rounded border-white/20 bg-white/10 text-indigo-600 focus:ring-0"
                      />
                      <div>
                        <p className="text-white/90 font-medium">Bit-Level SHA-256 Deduplication</p>
                        <p className="text-white/40 text-[11px] mt-0.5">
                          Halt re-processing and isolate identical files into storage/duplicates
                        </p>
                      </div>
                    </label>

                    <label className="flex items-start gap-3 rounded-lg border border-white/[0.04] bg-white/[0.01] p-3.5 hover:bg-white/[0.03] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.enable_ocr}
                        onChange={(e) =>
                          updateSetting("enable_ocr", e.target.checked)
                        }
                        className="mt-0.5 rounded border-white/20 bg-white/10 text-indigo-600 focus:ring-0"
                      />
                      <div>
                        <p className="text-white/90 font-medium">Tesseract OCR Processing</p>
                        <p className="text-white/40 text-[11px] mt-0.5">
                          Perform optical character recognition on scanned images and raster PDFs
                        </p>
                      </div>
                    </label>

                    <label className="flex items-start gap-3 rounded-lg border border-white/[0.04] bg-white/[0.01] p-3.5 hover:bg-white/[0.03] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.enable_ai}
                        onChange={(e) =>
                          updateSetting("enable_ai", e.target.checked)
                        }
                        className="mt-0.5 rounded border-white/20 bg-white/10 text-indigo-600 focus:ring-0"
                      />
                      <div>
                        <p className="text-white/90 font-medium">Local Ollama LLM Classification</p>
                        <p className="text-white/40 text-[11px] mt-0.5">
                          Execute strict JSON field extraction and category classification
                        </p>
                      </div>
                    </label>
                  </div>

                  {/* Confidence Slider */}
                  <div className="pt-4 border-t border-white/[0.06] space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <div>
                        <span className="font-medium text-white/90">
                          AI Confidence Approval Threshold
                        </span>
                        <p className="text-white/40 text-[11px]">
                          Documents scoring below this score are automatically flagged as Review Required
                        </p>
                      </div>
                      <span className="font-mono text-sm font-bold text-indigo-400">
                        {Math.round(settings.confidence_threshold * 100)}%
                      </span>
                    </div>

                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="5"
                      value={Math.round(settings.confidence_threshold * 100)}
                      onChange={(e) =>
                        updateSetting(
                          "confidence_threshold",
                          Number(e.target.value) / 100
                        )
                      }
                      className="w-full accent-indigo-500 cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] text-white/30 font-mono">
                      <span>0% (Lenient)</span>
                      <span>50%</span>
                      <span>60% (Default)</span>
                      <span>80%</span>
                      <span>100% (Strict)</span>
                    </div>
                  </div>
                </div>

                {/* Storage directories config */}
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                    <Folder className="h-4 w-4 text-emerald-400" />
                    Storage Hierarchy Settings
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="text-xs font-medium text-white/70 block mb-1">
                        Default Watcher Incoming Directory
                      </label>
                      <input
                        type="text"
                        value={settings.default_incoming_folder}
                        onChange={(e) =>
                          updateSetting("default_incoming_folder", e.target.value)
                        }
                        className="w-full rounded-lg border border-white/[0.08] bg-black/40 px-3 py-2 font-mono text-indigo-300 text-xs focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-medium text-white/70 block mb-1">
                        Default Organized Target Directory
                      </label>
                      <input
                        type="text"
                        value={settings.default_organized_folder}
                        onChange={(e) =>
                          updateSetting("default_organized_folder", e.target.value)
                        }
                        className="w-full rounded-lg border border-white/[0.08] bg-black/40 px-3 py-2 font-mono text-emerald-300 text-xs focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── Tab 3: Privacy & Local AI Architecture ──────────────── */}
            {activeTab === "privacy" && (
              <div className="space-y-6">
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-6 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="rounded-xl bg-indigo-500/10 p-3 text-indigo-400">
                      <Lock className="h-6 w-6" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-white">
                        100% Offline & Local Execution Guarantee
                      </h3>
                      <p className="text-xs text-white/40">
                        Zero third-party cloud AI APIs · Complete data confidentiality
                      </p>
                    </div>
                  </div>

                  <div className="rounded-lg border border-white/[0.06] bg-black/30 p-4 space-y-3 text-xs leading-relaxed text-white/70">
                    <p>
                      PARASITE is engineered around a self-hosted, private-AI architecture. Document parsing, OCR, embeddings, and inference run through your configured backend, PostgreSQL database, and private Ollama server rather than third-party commercial LLM APIs.
                    </p>
                    <ul className="list-disc pl-5 space-y-1.5 text-white/60">
                      <li>
                        <strong className="text-white/90">OCR Engine:</strong> Runs on the backend host via Tesseract OCR.
                      </li>
                      <li>
                        <strong className="text-white/90">AI Model:</strong> Runs on your private Ollama server via the backend <code className="text-indigo-300">OLLAMA_BASE_URL</code> configuration.
                      </li>
                      <li>
                        <strong className="text-white/90">Database:</strong> Stored inside your configured PostgreSQL cluster with pgvector embeddings.
                      </li>
                      <li>
                        <strong className="text-white/90">Filesystem:</strong> Deterministic file organization and SHA-256 deduplication run strictly within the backend storage root.
                      </li>
                    </ul>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="rounded-lg border border-white/[0.06] bg-white/[0.01] p-3 text-center">
                      <p className="text-white/40 uppercase text-[10px]">Commercial AI APIs</p>
                      <p className="text-emerald-400 font-bold text-lg mt-0.5">0</p>
                      <p className="text-white/30 text-[11px]">Private Ollama inference only</p>
                    </div>

                    <div className="rounded-lg border border-white/[0.06] bg-white/[0.01] p-3 text-center">
                      <p className="text-white/40 uppercase text-[10px]">Active Model</p>
                      <p className="text-indigo-400 font-bold text-sm mt-1 truncate">
                        {diagnostics?.services?.find((s) => s.name === "ollama")?.detail ?? "Configured Ollama"}
                      </p>
                      <p className="text-white/30 text-[11px]">via configured Ollama runtime</p>
                    </div>

                    <div className="rounded-lg border border-white/[0.06] bg-white/[0.01] p-3 text-center">
                      <p className="text-white/40 uppercase text-[10px]">Deduplication</p>
                      <p className="text-purple-400 font-bold text-sm mt-1">SHA-256 Bitwise</p>
                      <p className="text-white/30 text-[11px]">Cryptographic hash verification</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── Tab 4: System Diagnostics ───────────────────────────── */}
            {activeTab === "diagnostics" && (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Live Infrastructure & Service Status
                    </h3>
                    <p className="text-xs text-white/40">
                      Real-time connectivity verification for the PARASITE stack
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={fetchData}
                    className="flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-white/70 hover:bg-white/[0.06] hover:text-white"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Ping Services
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* FastAPI Backend */}
                  <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="rounded-lg bg-indigo-500/10 p-2.5 text-indigo-400">
                          <Server className="h-5 w-5" />
                        </div>
                        <div>
                          <h4 className="text-sm font-semibold text-white">FastAPI Backend</h4>
                          <p className="text-xs text-white/40">REST API v{health?.version ?? "1.0.0"}</p>
                        </div>
                      </div>
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${
                        health
                          ? "bg-emerald-500/15 text-emerald-400 ring-emerald-500/30"
                          : "bg-red-500/15 text-red-400 ring-red-500/30"
                      }`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${health ? "bg-emerald-400" : "bg-red-400"}`} />
                        {health ? "Operational" : "Offline"}
                      </span>
                    </div>
                    <div className="mt-4 space-y-1.5 text-xs font-mono text-white/60 bg-black/30 p-3 rounded-lg border border-white/[0.04]">
                      <p>Host: {API_BASE_URL}</p>
                      <p>Status: {health?.status ?? "unknown"}</p>
                      <p>Last Ping: {health?.timestamp ? new Date(health.timestamp).toLocaleTimeString() : "—"}</p>
                    </div>
                  </div>

                  {/* PostgreSQL Database */}
                  {(() => {
                    const pg = diagnostics?.services?.find((s) => s.name === "postgresql");
                    const isOk = pg?.status === "ok";
                    return (
                      <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5">
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-3">
                            <div className="rounded-lg bg-blue-500/10 p-2.5 text-blue-400">
                              <Database className="h-5 w-5" />
                            </div>
                            <div>
                              <h4 className="text-sm font-semibold text-white">PostgreSQL Database</h4>
                              <p className="text-xs text-white/40">PostgreSQL · Relational & Vector</p>
                            </div>
                          </div>
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${
                            pg == null
                              ? "bg-yellow-500/15 text-yellow-400 ring-yellow-500/30"
                              : isOk
                                ? "bg-emerald-500/15 text-emerald-400 ring-emerald-500/30"
                                : "bg-red-500/15 text-red-400 ring-red-500/30"
                          }`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${
                              pg == null ? "bg-yellow-400" : isOk ? "bg-emerald-400" : "bg-red-400"
                            }`} />
                            {pg == null ? "Checking…" : isOk ? "Connected" : "Error"}
                          </span>
                        </div>
                        <div className="mt-4 space-y-1.5 text-xs font-mono text-white/60 bg-black/30 p-3 rounded-lg border border-white/[0.04]">
                          <p>Engine: PostgreSQL + pgvector</p>
                          <p>Connection: Configured DATABASE_URL</p>
                          <p>Detail: {pg?.detail ?? "—"}</p>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Ollama LLM */}
                  {(() => {
                    const ollama = diagnostics?.services?.find((s) => s.name === "ollama");
                    const isOk = ollama?.status === "ok";
                    return (
                      <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5">
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-3">
                            <div className="rounded-lg bg-purple-500/10 p-2.5 text-purple-400">
                              <Bot className="h-5 w-5" />
                            </div>
                            <div>
                              <h4 className="text-sm font-semibold text-white">Ollama LLM</h4>
                              <p className="text-xs text-white/40">Structured AI Extraction Engine</p>
                            </div>
                          </div>
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${
                            ollama == null
                              ? "bg-yellow-500/15 text-yellow-400 ring-yellow-500/30"
                              : isOk
                                ? "bg-emerald-500/15 text-emerald-400 ring-emerald-500/30"
                                : "bg-red-500/15 text-red-400 ring-red-500/30"
                          }`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${
                              ollama == null ? "bg-yellow-400" : isOk ? "bg-emerald-400" : "bg-red-400"
                            }`} />
                            {ollama == null ? "Checking…" : isOk ? "Active" : "Unavailable"}
                          </span>
                        </div>
                        <div className="mt-4 space-y-1.5 text-xs font-mono text-white/60 bg-black/30 p-3 rounded-lg border border-white/[0.04]">
                          <p>Runtime: Configured OLLAMA_BASE_URL</p>
                          <p>{ollama?.detail ?? "—"}</p>
                          <p>Format: JSON Schema Constrained</p>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Tesseract OCR */}
                  {(() => {
                    const tess = diagnostics?.services?.find((s) => s.name === "tesseract");
                    const isOk = tess?.status === "ok";
                    return (
                      <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5">
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-3">
                            <div className="rounded-lg bg-amber-500/10 p-2.5 text-amber-400">
                              <Eye className="h-5 w-5" />
                            </div>
                            <div>
                              <h4 className="text-sm font-semibold text-white">Tesseract OCR</h4>
                              <p className="text-xs text-white/40">Image & Scanned PDF Extraction</p>
                            </div>
                          </div>
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${
                            tess == null
                              ? "bg-yellow-500/15 text-yellow-400 ring-yellow-500/30"
                              : isOk
                                ? "bg-emerald-500/15 text-emerald-400 ring-emerald-500/30"
                                : "bg-red-500/15 text-red-400 ring-red-500/30"
                          }`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${
                              tess == null ? "bg-yellow-400" : isOk ? "bg-emerald-400" : "bg-red-400"
                            }`} />
                            {tess == null ? "Checking…" : isOk ? "Ready" : "Not Found"}
                          </span>
                        </div>
                        <div className="mt-4 space-y-1.5 text-xs font-mono text-white/60 bg-black/30 p-3 rounded-lg border border-white/[0.04]">
                          <p>Binary: TESSERACT_CMD / system PATH</p>
                          <p>Version: {tess?.detail ?? "—"}</p>
                          <p>Language: eng (English)</p>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
