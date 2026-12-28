"use client";

import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const PALETTE = ["#12392D", "#E2A229", "#2F8A5A", "#33528A", "#C4432E", "#7C3F6E"];

// Projects per domain per year, plus a dashed forecast segment for next year
export default function TrendLines({ years, trends }) {
  const top = [...trends].sort((a, b) => sum(b.points) - sum(a.points)).slice(0, 5);
  if (!years.length || !top.length) return null;
  const nextYear = top[0].forecast.year;

  const rows = [...years, nextYear].map((year) => {
    const row = { year: String(year) };
    for (const t of top) {
      const p = t.points.find((x) => x.year === year);
      if (p) row[t.name] = p.count;
      // Forecast line: last real point + next year's estimate
      if (year === years[years.length - 1]) row[`${t.name} (forecast)`] = p?.count ?? 0;
      if (year === nextYear) row[`${t.name} (forecast)`] = t.forecast.count;
    }
    return row;
  });

  return (
    <ResponsiveContainer width="100%" height={280}>
      <LineChart data={rows} margin={{ top: 8, right: 16, bottom: 0, left: -16 }}>
        <CartesianGrid stroke="#E2E5DE" vertical={false} />
        <XAxis dataKey="year" tickLine={false} axisLine={false} tick={{ fill: "#87918B", fontSize: 12 }} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "#87918B", fontSize: 12 }} />
        <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #E2E5DE", fontSize: 13 }} />
        <Legend wrapperStyle={{ fontSize: 12.5, paddingTop: 8 }} payload={top.map((t, i) => ({ value: t.name, type: "line", color: PALETTE[i] }))} />
        {top.map((t, i) => (
          <Line key={t.name} type="monotone" dataKey={t.name} stroke={PALETTE[i]} strokeWidth={2.5} dot={{ r: 3 }} animationDuration={1000} connectNulls />
        ))}
        {top.map((t, i) => (
          <Line key={`${t.name}-f`} type="monotone" dataKey={`${t.name} (forecast)`} stroke={PALETTE[i]} strokeWidth={2} strokeDasharray="5 5" dot={{ r: 3, strokeDasharray: "" }} legendType="none" animationDuration={1000} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

// Total of all points of a line
const sum = (pts) => pts.reduce((s, p) => s + p.count, 0);
