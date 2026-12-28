"use client";

import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { plural } from "@/lib/format";

// Colour for each level of a domain
const COLORS = { crowded: "#E2A229", balanced: "#12392D", underexplored: "#87B3A3" };

// Horizontal bars: projects per domain, coloured by crowded / balanced / underexplored
export default function DomainBars({ data }) {
  const height = Math.max(80, data.length * 40);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 40, bottom: 0, left: 0 }} barCategoryGap={8}>
        <XAxis type="number" hide allowDecimals={false} />
        <YAxis type="category" dataKey="name" width={130} tickLine={false} axisLine={false} tick={{ fill: "#4E5A53", fontSize: 13 }} />
        <Tooltip
          cursor={{ fill: "rgba(18,57,45,0.05)" }}
          contentStyle={{ borderRadius: 10, border: "1px solid #E2E5DE", fontSize: 13 }}
          formatter={(v, _n, p) => [`${plural(v, "project")} (${p.payload.percent}%)`, p.payload.level]}
        />
        <Bar dataKey="count" radius={[0, 6, 6, 0]} maxBarSize={24} animationDuration={900}>
          {data.map((d) => (
            <Cell key={d.name} fill={COLORS[d.level]} />
          ))}
          <LabelList dataKey="count" position="right" style={{ fill: "#16201B", fontSize: 13, fontWeight: 600 }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
