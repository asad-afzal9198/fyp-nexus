"use client";

// Charts of the Contribution tab

import { Bar as RBar, BarChart, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { MEMBER_COLORS as COLORS } from "./colors";

// Donut: each member's share of finished tasks + commits
export function ShareDonut({ data }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={62} outerRadius={98} paddingAngle={2} stroke="none" animationDuration={900}>
          {data.map((_, i) => (
            <Cell key={i} fill={COLORS[i % COLORS.length]} />
          ))}
        </Pie>
        <Tooltip formatter={(v) => `${v}%`} contentStyle={{ borderRadius: 10, border: "1px solid #E2E5DE", fontSize: 13 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}

// Stacked bars: on-time, late, open and overdue tasks per member
export function TaskBars({ data }) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }} barSize={34}>
        <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: "#4E5A53", fontSize: 13 }} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "#87918B", fontSize: 12 }} />
        <Tooltip cursor={{ fill: "rgba(18,57,45,0.05)" }} contentStyle={{ borderRadius: 10, border: "1px solid #E2E5DE", fontSize: 13 }} />
        <Legend wrapperStyle={{ fontSize: 12.5 }} formatter={(name) => <span style={{ color: "#4E5A53" }}>{name}</span>} />
        <RBar dataKey="On time" stackId="a" fill="#2F8A5A" animationDuration={800} />
        <RBar dataKey="Late" stackId="a" fill="#D27D24" animationDuration={800} />
        <RBar dataKey="In progress" stackId="a" fill="#CBD1C8" animationDuration={800} />
        <RBar dataKey="Overdue" stackId="a" fill="#C4432E" radius={[6, 6, 0, 0]} animationDuration={800} />
      </BarChart>
    </ResponsiveContainer>
  );
}
