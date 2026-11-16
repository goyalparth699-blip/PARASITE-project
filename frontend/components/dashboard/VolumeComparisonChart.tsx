"use client";

import { useEffect, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import type { TypeDistributionItem } from "@/types";

interface Props {
  data: TypeDistributionItem[];
}

export function VolumeComparisonChart({ data }: Props) {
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
        <p>No document category volume data</p>
      </div>
    );
  }

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 10, right: 10, left: -20, bottom: 25 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
          <XAxis
            dataKey="type"
            stroke="rgba(255,255,255,0.4)"
            fontSize={11}
            tickLine={false}
            interval={0}
            angle={-15}
            textAnchor="end"
          />
          <YAxis
            stroke="rgba(255,255,255,0.4)"
            fontSize={11}
            tickLine={false}
            allowDecimals={false}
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
            formatter={(value: any) => [`${value} documents`, "Count"]}
          />
          <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={45}>
            {data.map((entry, index) => (
              <Cell key={`bar-${index}`} fill={entry.color || "#6366f1"} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
