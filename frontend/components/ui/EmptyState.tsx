/**
 * PARASITE — Empty State Component
 * ==================================
 * Displayed when a list has no items. Provides context and a call to action.
 */

import { FileX2 } from "lucide-react";

interface EmptyStateProps {
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="mb-4 rounded-xl bg-white/5 p-4 ring-1 ring-white/10">
        <FileX2 className="h-8 w-8 text-white/30" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-white/70">{title}</h3>
      <p className="mt-2 max-w-sm text-sm text-white/40">{description}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
