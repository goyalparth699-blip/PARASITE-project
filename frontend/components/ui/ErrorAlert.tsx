/**
 * PARASITE — Error Alert Component
 * ==================================
 * Displays backend errors and network failures clearly.
 * Never hides errors behind generic messages.
 */

import { AlertCircle } from "lucide-react";

interface ErrorAlertProps {
  message: string;
  detail?: string;
  onRetry?: () => void;
}

export function ErrorAlert({ message, detail, onRetry }: ErrorAlertProps) {
  return (
    <div
      role="alert"
      className="rounded-lg border border-red-500/30 bg-red-500/10 p-4"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-red-400" aria-hidden="true" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-red-300">{message}</p>
          {detail && (
            <p className="mt-1 text-xs text-red-400/70 font-mono break-words">
              {detail}
            </p>
          )}
        </div>
        {onRetry && (
          <button
            onClick={onRetry}
            className="flex-shrink-0 rounded-md bg-red-500/20 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/30 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-400"
          >
            Retry
          </button>
        )}
      </div>
    </div>
  );
}
