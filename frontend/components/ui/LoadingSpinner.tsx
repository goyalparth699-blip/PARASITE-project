/**
 * PARASITE — Loading Spinner Component
 * ======================================
 * Simple, accessible loading indicator.
 */

interface LoadingSpinnerProps {
  size?: "sm" | "md" | "lg";
  label?: string;
}

const sizeMap = {
  sm: "h-4 w-4 border-2",
  md: "h-8 w-8 border-2",
  lg: "h-12 w-12 border-2",
};

export function LoadingSpinner({
  size = "md",
  label = "Loading...",
}: LoadingSpinnerProps) {
  return (
    <div className="flex flex-col items-center gap-3" role="status" aria-label={label}>
      <div
        className={`animate-spin rounded-full border-white/10 border-t-indigo-500 ${sizeMap[size]}`}
        aria-hidden="true"
      />
      <span className="text-sm text-white/40">{label}</span>
    </div>
  );
}
