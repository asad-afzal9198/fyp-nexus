"use client";

// Leadership overview: the first page of the rector, dean and head of department

import clsx from "clsx";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { FolderKanban, GraduationCap, UserRound, Gauge, AlertTriangle, CheckCircle2, Lightbulb, Sparkles } from "lucide-react";
import { get } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { STATIONS } from "@/lib/journey";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import JourneyRail from "@/components/ui/JourneyRail";
import { Select } from "@/components/ui/Field";
import { Stat } from "@/components/ui/Stat";
import Bar from "@/components/ui/Bar";
import { DashboardSkeleton, Skeleton } from "@/components/ui/Loader";
import { ErrorState } from "@/components/ui/States";
import { DomainBars, TrendLines } from "@/components/charts/lazy";

export default function LeadershipOverview() {
  const { user } = useAuth();
  const [departmentId, setDepartmentId] = useState("");
  // No department chosen means all departments
  const params = departmentId ? { departmentId } : undefined;

  const overview = useQuery({ queryKey: ["leadership", "overview", departmentId], queryFn: () => get("/leadership/overview", params) });
  const domains = useQuery({ queryKey: ["leadership", "domains", departmentId], queryFn: () => get("/leadership/domains", params) });
  const departments = useQuery({ queryKey: ["leadership", "departments"], queryFn: () => get("/leadership/departments") });

  if (overview.isLoading) return <DashboardSkeleton />;
  if (overview.isError) return <ErrorState error={overview.error} onRetry={overview.refetch} />;

  const o = overview.data;
  const k = o.kpis;
  // Number of groups at each station of the project journey
  const pipeline = STATIONS.map((s) => s.statuses.reduce((sum, st) => sum + (o.groupsByStatus[st] || 0), 0));
  // The title depends on how much this person may see
  const scopeName = user.role === "HOD" ? o.departments[0]?.name : user.role === "DEAN" ? `${o.departments[0]?.institute?.code || "Institute"}` : "University";

  return (
    <>
      <PageHeader
        title={`${scopeName} overview`}
        subtitle="Current final year projects across your departments"
        actions={
          o.departments.length > 1 || departmentId ? (
            <Select id="dept" label="Department" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
              <option value="">All departments</option>
              {(departments.data?.departments || []).map((d) => (
                <option key={d.department.id} value={d.department.id}>
                  {d.department.name}
                </option>
              ))}
            </Select>
          ) : null
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Active projects" value={k.activeProjects} icon={FolderKanban} />
        <Stat label="Students" value={k.students} icon={GraduationCap} />
        <Stat label="Supervisors" value={k.supervisors} icon={UserRound} />
        <Stat label="Average progress" value={k.averageProgress} suffix="%" icon={Gauge} />
        <Stat label="At risk" value={k.atRisk} icon={AlertTriangle} tone={k.atRisk ? "risk" : undefined} hint={`${k.needAttention} need attention`} />
        <Stat label="Completion rate" value={k.completionRate ?? "—"} suffix={k.completionRate != null ? "%" : undefined} icon={CheckCircle2} hint="Closed sessions" />
      </div>

      <Panel className="mb-5" title="Project pipeline">
        <JourneyRail counts={pipeline} className="pt-2" />
      </Panel>

      <div className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel
          title="Projects by domain"
          action={
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-ink-2">
              <Legend color="bg-marigold" label="Crowded" />
              <Legend color="bg-forest" label="Balanced" />
              <Legend color="bg-[#87B3A3]" label="Underexplored" />
            </div>
          }
        >
          {domains.isLoading ? (
            <Skeleton className="h-48" />
          ) : domains.data?.current.length ? (
            <DomainBars data={domains.data.current} />
          ) : (
            <p className="text-sm text-ink-2">Domains appear once groups have approved proposals.</p>
          )}
        </Panel>

        <Panel title="Domain trends" action={<span className="text-[12px] text-ink-3">Dashed line: next-year forecast</span>}>
          {domains.isLoading ? (
            <Skeleton className="h-64" />
          ) : domains.data?.years.length > 1 ? (
            <TrendLines years={domains.data.years} trends={domains.data.trends} />
          ) : (
            <p className="text-sm text-ink-2">Trends need archived projects from at least two years. They build up automatically as sessions are archived.</p>
          )}
        </Panel>
      </div>

      {domains.data?.current.length > 0 && <Insights domains={domains.data} kpis={k} departmentId={departmentId} />}

      {(departments.data?.departments.length || 0) > 1 && !departmentId && (
        <Panel title="Department comparison" className="mt-5" bodyClassName="p-0 pt-3">
          <div className="scroll-hint scrollbar-thin relative overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="whitespace-nowrap border-b border-line bg-forest-mist/35 text-[12.5px] text-ink-2">
                  <th className="px-5 py-2.5 font-medium">Department</th>
                  <th className="px-3 py-2.5 font-medium">Active</th>
                  <th className="w-[28%] px-3 py-2.5 font-medium">Average progress</th>
                  <th className="px-3 py-2.5 font-medium">At risk</th>
                  <th className="px-3 py-2.5 font-medium">No supervisor</th>
                  <th className="px-5 py-2.5 font-medium">Archived, avg grade</th>
                </tr>
              </thead>
              <tbody>
                {departments.data.departments.map((r, i) => (
                  <motion.tr key={r.department.id} className="border-b border-line/70 last:border-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.05 }}>
                    <td className="px-5 py-3 font-medium">{r.department.name}</td>
                    <td className="num px-3 py-3 font-semibold">{r.activeProjects}</td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2">
                        <Bar value={r.averageProgress} className="flex-1" delay={i * 0.05} />
                        <span className="num w-10 text-right">{r.averageProgress}%</span>
                      </div>
                    </td>
                    <td className={clsx("num px-3 py-3", r.atRisk ? "font-semibold text-risk" : "text-ink-3")}>{r.atRisk}</td>
                    <td className={clsx("num px-3 py-3", r.unallocated ? "text-warn" : "text-ink-3")}>{r.unallocated}</td>
                    <td className="px-5 py-3 text-ink-2">
                      {r.archivedProjects}
                      {r.averageGrade != null && `, ${r.averageGrade}%`}
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </>
  );
}

// Coloured square with its meaning, for the chart
function Legend({ color, label }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={clsx("h-2.5 w-2.5 rounded-sm", color)} aria-hidden="true" />
      {label}
    </span>
  );
}

// AI-written briefing from the AI service. Until it answers (or if it isn't
// running), plain statements computed from the numbers are shown instead.
function Insights({ domains, kpis, departmentId }) {
  const ai = useQuery({
    queryKey: ["leadership", "insights", departmentId],
    queryFn: () => get("/leadership/insights", departmentId ? { departmentId } : undefined),
    retry: false,
    staleTime: 10 * 60 * 1000,
  });
  if (ai.data?.summary) return <AiInsights data={ai.data} />;

  // Without an AI answer, the sentences are made from the numbers
  const top = domains.current[0];
  const under = domains.current.filter((d) => d.level === "underexplored").map((d) => d.name);
  const rising = domains.trends.filter((t) => t.changePercent > 0).sort((a, b) => b.changePercent - a.changePercent)[0];
  const lines = [
    top && `${top.name} is the most common domain right now, with ${top.percent}% of active projects.`,
    under.length && `${under.slice(0, 3).join(", ")} ${under.length === 1 ? "has" : "have"} very few projects and could be encouraged.`,
    rising && `${rising.name} grew ${rising.changePercent}% across archived years; the forecast expects about ${rising.forecast.count} projects in ${rising.forecast.year}.`,
    kpis.atRisk > 0 && `${kpis.atRisk} project${kpis.atRisk > 1 ? "s are" : " is"} at risk from overdue work or inactivity.`,
  ].filter(Boolean);
  if (!lines.length) return null;
  return (
    <Panel title="What the numbers say" className="mt-5" action={<Lightbulb className="h-4 w-4 text-marigold-deep" aria-hidden="true" />}>
      <ul className="space-y-2.5">
        {lines.map((l) => (
          <li key={l} className="flex gap-3 text-[14.5px] leading-relaxed">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-marigold" aria-hidden="true" />
            {l}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

// The summary, highlights and recommendations from the AI answer
function AiInsights({ data }) {
  const Item = ({ text }) => (
    <li className="flex gap-3 text-[14.5px] leading-relaxed">
      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-marigold" aria-hidden="true" />
      {text}
    </li>
  );
  return (
    <Panel
      title="What the numbers say"
      className="mt-5"
      action={
        <span className="inline-flex items-center gap-1.5 text-[12.5px] text-marigold-deep">
          <Sparkles className="h-4 w-4" aria-hidden="true" /> {data.usedLlm ? "Written by AI" : "Automatic summary"}
        </span>
      }
    >
      <p className="text-[15px] leading-relaxed">{data.summary}</p>
      <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
        {data.highlights?.length > 0 && (
          <div>
            <h3 className="mb-2 text-[13px] font-medium text-ink-2">Highlights</h3>
            <ul className="space-y-2">{data.highlights.map((t) => <Item key={t} text={t} />)}</ul>
          </div>
        )}
        {data.recommendations?.length > 0 && (
          <div>
            <h3 className="mb-2 text-[13px] font-medium text-ink-2">Recommended actions</h3>
            <ul className="space-y-2">{data.recommendations.map((t) => <Item key={t} text={t} />)}</ul>
          </div>
        )}
      </div>
    </Panel>
  );
}
