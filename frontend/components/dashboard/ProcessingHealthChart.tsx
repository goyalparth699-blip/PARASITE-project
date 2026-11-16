"use client";

import { useEffect, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import type { OutcomeByTypeItem } from "@/types";

interface Props {
  data: OutcomeByTypeItem[];
}

export function ProcessingHealthChart({ data }: Props) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return <div className="h-64 flex items-center justify-center text-xs text-white/30">Loading chart…</div>;
  }

  if (!data || data.length === 0) {
    return (
      <div className="h-64 flex flex-col items-center justify-center text-xs text-white/40">
        <p>No processing outcomes recorded yet</p>
      </div>
    );
  }

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          layout="vertical"
          data={data}
          margin={{ top: 10, right: 20, left: 25, bottom: 5 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
          <XAxis
            type="number"
            stroke="rgba(255,255,255,0.4)"
            fontSize={11}
            tickLine={false}
            allowDecimals={false}
          />
          <YAxis
            type="category"
            dataKey="type"
            stroke="rgba(255,255,255,0.4)"
            fontSize={11}
            tickLine={false}
            width={75}
          />
          <Tooltip
            cursor={{ fill: "rgba(255,255,255,0.03)" }}
            contentStyle={{
              backgroundColor: "#181926",
              borderColor: "rgba(255,255,255,0.1)",
              borderRadius: "0.5rem",
              fontSize: "0.75rem",
              color: "#fff",
              boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.5)",
            }}
          />
          <Legend
            verticalAlign="top"
            height={32}
            formatter={(value) => (
              <span className="text-xs text-white/70 capitalize">{value.replace("_", " ")}</span>
            )}
          />
          <Bar
            dataKey="processed"
            name="Processed"
            stackId="a"
            fill="#10b981"
            radius={[0, 0, 0, 0]}
          />
          <Bar
            dataKey="review_required"
            name="Review Req."
            stackId="a"
            fill="#f59e0b"
          />
          <Bar
            dataKey="duplicate"
            name="Duplicate"
            stackId="a"
            fill="#a855f7"
          />
          <Bar
            dataKey="failed"
            name="Failed"
            stackId="a"
            fill="#ef4444"
            radius={[0, 4, 4, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
