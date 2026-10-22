/**
 * PARASITE — Dashboard Stats Card
 * =================================
 * A single metric card used in the dashboard overview row.
 */

interface StatsCardProps {
  label: string;
  value: number | string;
  icon: React.ReactNode;
  colorClass?: string;
  description?: string;
}

export function StatsCard({
  label,
  value,
  icon,
  colorClass = "text-indigo-400",
  description,
}: StatsCardProps) {
  return (
    <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-5 transition-colors hover:border-white/[0.12] hover:bg-white/[0.05]">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-white/50">{label}</p>
        <span className={`${colorClass}`} aria-hidden="true">
          {icon}
        </span>
      </div>
      <p className="mt-3 text-3xl font-bold tracking-tight text-white">
        {value}
      </p>
      {description && (
        <p className="mt-1 text-xs text-white/30">{description}</p>
      )}
    </div>
  );
}
