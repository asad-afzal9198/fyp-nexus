"use client";

import { Bar as RBar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

// Active, at-risk and unsupervised projects per department
export default function DepartmentBars({ data }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }} barGap={4}>
        <CartesianGrid stroke="#E2E5DE" vertical={false} />
        <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: "#4E5A53", fontSize: 13 }} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "#87918B", fontSize: 12 }} />
        <Tooltip cursor={{ fill: "rgba(18,57,45,0.05)" }} contentStyle={{ borderRadius: 10, border: "1px solid #E2E5DE", fontSize: 13 }} />
        <Legend wrapperStyle={{ fontSize: 12.5 }} formatter={(name) => <span style={{ color: "#4E5A53" }}>{name}</span>} />
        <RBar dataKey="Active" fill="#12392D" radius={[5, 5, 0, 0]} maxBarSize={44} animationDuration={800} />
        <RBar dataKey="At risk" fill="#C4432E" radius={[5, 5, 0, 0]} maxBarSize={44} animationDuration={800} />
        <RBar dataKey="No supervisor" fill="#E2A229" radius={[5, 5, 0, 0]} maxBarSize={44} animationDuration={800} />
      </BarChart>
    </ResponsiveContainer>
  );
}
