"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Workflow,
  Plus,
  Edit,
  Trash2,
  ToggleLeft,
  ToggleRight,
} from "lucide-react";

import {
  getWorkflows,
  createWorkflow,
  updateWorkflow,
  deleteWorkflow,
} from "@/lib/api";
import type { WorkflowDef } from "@/types";
import { TopBar } from "@/components/layout/TopBar";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import { EmptyState } from "@/components/ui/EmptyState";

const DOCUMENT_TYPES = [
  "Invoice",
  "Certificate",
  "Report",
  "Application",
  "Identity",
  "Other",
] as const;

interface WorkflowFormState {
  name: string;
  description: string;
  document_type: string;
  min_confidence: number;
  require_review: boolean;
  auto_approve: boolean;
  is_active: boolean;
}

const DEFAULT_FORM_STATE: WorkflowFormState = {
  name: "",
  description: "",
  document_type: "Invoice",
  min_confidence: 0.75,
  require_review: false,
  auto_approve: false,
  is_active: true,
};

function parseConfidence(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.min(1, Math.max(0, value));
  }
  return 0.75;
}

function parseBoolean(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function parseDocumentType(value: unknown): string {
  if (typeof value === "string" && value.trim().length > 0) {
    return value;
  }
  return "Invoice";
}

export default function WorkflowsPage() {
  const [workflows, setWorkflows] = useState<WorkflowDef[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<WorkflowFormState>(DEFAULT_FORM_STATE);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchWorkflows = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getWorkflows();
      setWorkflows(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load workflows."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    getWorkflows()
      .then((data) => {
        if (!cancelled) {
          setWorkflows(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load workflows."
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const openCreateForm = () => {
    setEditingId(null);
    setForm(DEFAULT_FORM_STATE);
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditForm = (wf: WorkflowDef) => {
    setEditingId(wf.id);
    setForm({
      name: wf.name,
      description: wf.description ?? "",
      document_type: parseDocumentType(wf.conditions?.document_type),
      min_confidence: parseConfidence(wf.conditions?.min_confidence),
      require_review: parseBoolean(wf.actions?.require_review, false),
      auto_approve: parseBoolean(wf.actions?.auto_approve, false),
      is_active: wf.is_active,
    });
    setFormError(null);
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setEditingId(null);
    setForm(DEFAULT_FORM_STATE);
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedName = form.name.trim();
    if (!trimmedName) {
      setFormError("Workflow name is required.");
      return;
    }

    setSubmitting(true);
    setFormError(null);
    setError(null);

    const payload = {
      name: trimmedName,
      description: form.description.trim() || null,
      conditions: {
        document_type: form.document_type,
        min_confidence: form.min_confidence,
      },
      actions: {
        require_review: form.require_review,
        auto_approve: form.auto_approve,
      },
      is_active: form.is_active,
    };

    try {
      if (editingId) {
        const updated = await updateWorkflow(editingId, payload);
        setWorkflows((prev) =>
          prev.map((wf) => (wf.id === editingId ? updated : wf))
        );
      } else {
        const created = await createWorkflow(payload);
        setWorkflows((prev) => [created, ...prev]);
      }
      closeForm();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to save workflow."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (wf: WorkflowDef) => {
    setTogglingId(wf.id);
    setError(null);
    try {
      const updated = await updateWorkflow(wf.id, {
        is_active: !wf.is_active,
      });
      setWorkflows((prev) =>
        prev.map((item) => (item.id === wf.id ? updated : item))
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update workflow status."
      );
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (wf: WorkflowDef) => {
    setDeletingId(wf.id);
    setError(null);
    try {
      await deleteWorkflow(wf.id);
      setWorkflows((prev) => prev.filter((item) => item.id !== wf.id));
      if (editingId === wf.id) {
        closeForm();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete workflow."
      );
    } finally {
      setDeletingId(null);
    }
  };

  const activeCount = workflows.filter((wf) => wf.is_active).length;

  return (
    <div className="min-h-full bg-[#0d0d0f] text-white">
      <TopBar
        title="Workflows"
        subtitle="Automate document routing, review gates, and approvals"
      />

      <div className="mx-auto max-w-5xl space-y-6 px-6 py-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/15 text-indigo-400">
              <Workflow className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">
                Automation Rules
              </h2>
              <p className="text-xs text-white/40">
                {workflows.length}{" "}
                {workflows.length === 1 ? "workflow" : "workflows"} configured ·{" "}
                {activeCount} active
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={isFormOpen && !editingId ? closeForm : openCreateForm}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm shadow-indigo-600/30 transition-colors hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-400"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {isFormOpen && !editingId ? "Close Form" : "Create Workflow"}
          </button>
        </div>

        {error && <ErrorAlert message={error} onRetry={fetchWorkflows} />}

        {isFormOpen && (
          <section
            aria-label={editingId ? "Edit workflow" : "Create workflow"}
            className="rounded-xl border border-indigo-500/30 bg-[#121216] p-6 shadow-lg shadow-black/40"
          >
            <div className="mb-5 flex items-center justify-between border-b border-white/[0.08] pb-4">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  {editingId ? "Edit Workflow" : "New Workflow"}
                </h3>
                <p className="text-xs text-white/40">
                  Define matching conditions and automated document actions
                </p>
              </div>
              <button
                type="button"
                onClick={closeForm}
                className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-white/60 transition-colors hover:bg-white/[0.08] hover:text-white"
              >
                Cancel
              </button>
            </div>

            {formError && (
              <div className="mb-4">
                <ErrorAlert message={formError} />
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label
                    htmlFor="workflow-name"
                    className="mb-1.5 block text-xs font-medium text-white/70"
                  >
                    Name
                  </label>
                  <input
                    id="workflow-name"
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, name: e.target.value }))
                    }
                    placeholder="e.g., Auto-approve high-confidence invoices"
                    className="w-full rounded-lg border border-white/[0.1] bg-[#0d0d0f] px-3 py-2 text-sm text-white placeholder:text-white/30 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="workflow-description"
                    className="mb-1.5 block text-xs font-medium text-white/70"
                  >
                    Description
                  </label>
                  <input
                    id="workflow-description"
                    type="text"
                    value={form.description}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        description: e.target.value,
                      }))
                    }
                    placeholder="Optional summary of what this rule does"
                    className="w-full rounded-lg border border-white/[0.1] bg-[#0d0d0f] px-3 py-2 text-sm text-white placeholder:text-white/30 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-white/[0.08] bg-[#0d0d0f] p-4">
                <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-indigo-300">
                  Conditions
                </h4>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  <div>
                    <label
                      htmlFor="workflow-document-type"
                      className="mb-1.5 block text-xs font-medium text-white/70"
                    >
                      Document Type
                    </label>
                    <select
                      id="workflow-document-type"
                      value={form.document_type}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          document_type: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-white/[0.1] bg-[#121216] px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    >
                      {DOCUMENT_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label
                        htmlFor="workflow-min-confidence"
                        className="text-xs font-medium text-white/70"
                      >
                        Minimum Confidence
                      </label>
                      <span className="font-mono text-xs font-semibold text-indigo-300">
                        {form.min_confidence.toFixed(2)} (
                        {Math.round(form.min_confidence * 100)}%)
                      </span>
                    </div>
                    <input
                      id="workflow-min-confidence"
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={form.min_confidence}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          min_confidence: parseFloat(e.target.value),
                        }))
                      }
                      className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-white/10 accent-indigo-500"
                    />
                    <div className="mt-1 flex justify-between text-[10px] text-white/30">
                      <span>0.00</span>
                      <span>0.50</span>
                      <span>1.00</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-white/[0.08] bg-[#0d0d0f] p-4">
                <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-indigo-300">
                  Actions
                </h4>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={form.require_review}
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        require_review: !prev.require_review,
                      }))
                    }
                    className={`flex items-center justify-between rounded-lg border px-4 py-3 text-left transition-colors ${
                      form.require_review
                        ? "border-indigo-500/40 bg-indigo-500/10"
                        : "border-white/[0.08] bg-[#121216] hover:border-white/[0.15]"
                    }`}
                  >
                    <div>
                      <p className="text-sm font-medium text-white">
                        Require Review
                      </p>
                      <p className="text-xs text-white/40">
                        Flag matching documents for manual review
                      </p>
                    </div>
                    {form.require_review ? (
                      <ToggleRight
                        className="h-6 w-6 flex-shrink-0 text-indigo-400"
                        aria-hidden="true"
                      />
                    ) : (
                      <ToggleLeft
                        className="h-6 w-6 flex-shrink-0 text-white/30"
                        aria-hidden="true"
                      />
                    )}
                  </button>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={form.auto_approve}
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        auto_approve: !prev.auto_approve,
                      }))
                    }
                    className={`flex items-center justify-between rounded-lg border px-4 py-3 text-left transition-colors ${
                      form.auto_approve
                        ? "border-indigo-500/40 bg-indigo-500/10"
                        : "border-white/[0.08] bg-[#121216] hover:border-white/[0.15]"
                    }`}
                  >
                    <div>
                      <p className="text-sm font-medium text-white">
                        Auto Approve
                      </p>
                      <p className="text-xs text-white/40">
                        Automatically mark matching documents processed
                      </p>
                    </div>
                    {form.auto_approve ? (
                      <ToggleRight
                        className="h-6 w-6 flex-shrink-0 text-indigo-400"
                        aria-hidden="true"
                      />
                    ) : (
                      <ToggleLeft
                        className="h-6 w-6 flex-shrink-0 text-white/30"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.08] pt-4">
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.is_active}
                  onClick={() =>
                    setForm((prev) => ({ ...prev, is_active: !prev.is_active }))
                  }
                  className="inline-flex items-center gap-2.5 rounded-lg border border-white/[0.08] bg-[#0d0d0f] px-3.5 py-2 text-sm font-medium text-white/80 transition-colors hover:border-white/[0.15]"
                >
                  {form.is_active ? (
                    <ToggleRight
                      className="h-5 w-5 text-indigo-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <ToggleLeft
                      className="h-5 w-5 text-white/30"
                      aria-hidden="true"
                    />
                  )}
                  <span>{form.is_active ? "Active" : "Inactive"}</span>
                </button>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={closeForm}
                    disabled={submitting}
                    className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-4 py-2 text-sm font-medium text-white/70 transition-colors hover:bg-white/[0.08] hover:text-white disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-500 disabled:opacity-50"
                  >
                    {submitting
                      ? "Saving..."
                      : editingId
                        ? "Update Workflow"
                        : "Create Workflow"}
                  </button>
                </div>
              </div>
            </form>
          </section>
        )}

        {loading ? (
          <div className="flex items-center justify-center rounded-xl border border-white/[0.08] bg-[#121216] py-16">
            <LoadingSpinner label="Loading workflows..." />
          </div>
        ) : workflows.length === 0 ? (
          <div className="rounded-xl border border-white/[0.08] bg-[#121216]">
            <EmptyState
              title="No workflows configured"
              description="Create your first workflow rule to automatically route, flag for review, or approve documents based on type and confidence."
              action={
                !isFormOpen ? (
                  <button
                    type="button"
                    onClick={openCreateForm}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-500"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Create Workflow
                  </button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className="space-y-3">
            {workflows.map((wf) => {
              const docType = parseDocumentType(wf.conditions?.document_type);
              const minConf = parseConfidence(wf.conditions?.min_confidence);
              const reqReview = parseBoolean(wf.actions?.require_review, false);
              const autoApp = parseBoolean(wf.actions?.auto_approve, false);
              const isToggling = togglingId === wf.id;
              const isDeleting = deletingId === wf.id;

              return (
                <article
                  key={wf.id}
                  className={`rounded-xl border p-5 transition-colors ${
                    wf.is_active
                      ? "border-white/[0.1] bg-[#121216]"
                      : "border-white/[0.06] bg-[#0d0d0f] opacity-75"
                  }`}
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="text-sm font-semibold text-white">
                          {wf.name}
                        </h3>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            wf.is_active
                              ? "bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/30"
                              : "bg-white/5 text-white/40 ring-1 ring-white/10"
                          }`}
                        >
                          {wf.is_active ? "Active" : "Paused"}
                        </span>
                      </div>

                      {wf.description && (
                        <p className="text-xs text-white/50">{wf.description}</p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                        <span className="rounded-md border border-white/[0.08] bg-[#0d0d0f] px-2.5 py-1 text-white/70">
                          Type:{" "}
                          <span className="font-medium text-indigo-300">
                            {docType}
                          </span>
                        </span>
                        <span className="rounded-md border border-white/[0.08] bg-[#0d0d0f] px-2.5 py-1 text-white/70">
                          Min Confidence:{" "}
                          <span className="font-mono font-medium text-indigo-300">
                            {Math.round(minConf * 100)}%
                          </span>
                        </span>
                        {reqReview && (
                          <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-medium text-amber-300">
                            Require Review
                          </span>
                        )}
                        {autoApp && (
                          <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-medium text-emerald-300">
                            Auto Approve
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-start">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={wf.is_active}
                        aria-label={`Toggle ${wf.name}`}
                        disabled={isToggling || isDeleting}
                        onClick={() => handleToggleActive(wf)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0d0d0f] px-2.5 py-1.5 text-xs font-medium text-white/70 transition-colors hover:border-indigo-500/40 hover:text-white disabled:opacity-50"
                      >
                        {wf.is_active ? (
                          <ToggleRight
                            className="h-5 w-5 text-indigo-400"
                            aria-hidden="true"
                          />
                        ) : (
                          <ToggleLeft
                            className="h-5 w-5 text-white/30"
                            aria-hidden="true"
                          />
                        )}
                        <span>{wf.is_active ? "On" : "Off"}</span>
                      </button>

                      <button
                        type="button"
                        aria-label={`Edit ${wf.name}`}
                        disabled={isDeleting}
                        onClick={() => openEditForm(wf)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0d0d0f] text-white/60 transition-colors hover:border-indigo-500/40 hover:bg-indigo-500/10 hover:text-indigo-300 disabled:opacity-50"
                      >
                        <Edit className="h-4 w-4" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        aria-label={`Delete ${wf.name}`}
                        disabled={isDeleting}
                        onClick={() => handleDelete(wf)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0d0d0f] text-white/60 transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}