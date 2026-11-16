"use client";

import type { StatusDistributionItem } from "@/types";

interface Props {
  data: StatusDistributionItem[];
  total: number;
}

export function StatusBreakdownBar({ data, total }: Props) {
  if (!data || data.length === 0 || total === 0) {
    return null;
  }

  return (
    <div className="space-y-3">
      {/* Segmented bar */}
      <div className="h-3 w-full rounded-full bg-white/[0.05] overflow-hidden flex">
        {data.map((item) => {
          if (item.count === 0) return null;
          const pct = Math.max(1, Math.round((item.count / total) * 100));
          return (
            <div
              key={item.status}
              style={{
                width: `${pct}%`,
                backgroundColor: item.color,
              }}
              title={`${item.label}: ${item.count} (${pct}%)`}
              className="h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full"
            />
          );
        })}
      </div>

      {/* Legend chips */}
      <div className="flex flex-wrap items-center gap-4 text-xs">
        {data.map((item) => {
          const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
          return (
            <div key={item.status} className="flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full inline-block"
                style={{ backgroundColor: item.color }}
              />
              <span className="text-white/60">{item.label}</span>
              <span className="font-semibold text-white/90">{item.count}</span>
              <span className="text-white/30 text-[10px]">({pct}%)</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
