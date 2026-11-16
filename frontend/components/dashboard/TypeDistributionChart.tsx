"use client";

import { useEffect, useState } from "react";
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import type { TypeDistributionItem } from "@/types";

interface Props {
  data: TypeDistributionItem[];
  total: number;
}

export function TypeDistributionChart({ data, total }: Props) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return <div className="h-64 flex items-center justify-center text-xs text-white/30">Loading chart…</div>;
  }

  if (!data || data.length === 0 || total === 0) {
    return (
      <div className="h-64 flex flex-col items-center justify-center text-xs text-white/40">
        <p>No document categories recorded yet</p>
      </div>
    );
  }

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="count"
            nameKey="type"
            cx="50%"
            cy="45%"
            innerRadius={55}
            outerRadius={85}
            paddingAngle={4}
            stroke="#12131a"
            strokeWidth={2}
          >
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.color || "#6366f1"} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{
              backgroundColor: "#181926",
              borderColor: "rgba(255,255,255,0.1)",
              borderRadius: "0.5rem",
              fontSize: "0.75rem",
              color: "#fff",
              boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.5)",
            }}
            formatter={(value: any, name: any, item: any) => [
              `${value} (${item.payload.percentage ?? 0}%)`,
              name,
            ]}
          />
          <Legend
            verticalAlign="bottom"
            height={36}
            formatter={(value) => (
              <span className="text-xs text-white/70 hover:text-white transition-colors">
                {value}
              </span>
            )}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
