"use client";

// Compares departments, supervisor workload and the technologies students use

import clsx from "clsx";
import { useQuery } from "@tanstack/react-query";
import { get } from "@/lib/api";
import { DepartmentBars } from "@/components/charts/lazy";
import { Table, Td, Tr } from "@/components/admin/Table";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Bar from "@/components/ui/Bar";
import Badge from "@/components/ui/Badge";
import { Stat } from "@/components/ui/Stat";
import { DashboardSkeleton, Skeleton } from "@/components/ui/Loader";
import { ErrorState } from "@/components/ui/States";

export default function LeadershipDepartments() {
  const depts = useQuery({ queryKey: ["leadership", "departments"], queryFn: () => get("/leadership/departments") });
  const sups = useQuery({ queryKey: ["leadership", "supervisors"], queryFn: () => get("/leadership/supervisors") });
  const tech = useQuery({ queryKey: ["leadership", "technologies"], queryFn: () => get("/leadership/technologies") });

  if (depts.isLoading) return <DashboardSkeleton />;
  if (depts.isError) return <ErrorState error={depts.error} onRetry={depts.refetch} />;
  const rows = depts.data.departments;
  // The chart needs simple rows: one per department, one number per bar
  const chart = rows.map((r) => ({ name: r.department.code || r.department.name, Active: r.activeProjects, "At risk": r.atRisk, "No supervisor": r.unallocated }));

  return (
    <>
      <PageHeader title="Departments and supervisors" subtitle="Compare departments, workload and the technologies students use" />

      <div className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title="Projects by department">
          <DepartmentBars data={chart} />
        </Panel>
        <Panel title="Most used technologies" action={<span className="text-[12px] text-ink-3">Approved proposals</span>}>
          {tech.isLoading ? (
            <Skeleton className="h-60" />
          ) : !tech.data?.current.length ? (
            <p className="text-sm text-ink-2">Appears once proposals are approved.</p>
          ) : (
            <ul className="space-y-2.5">
              {tech.data.current.slice(0, 10).map((t, i) => (
                <li key={t.name} className="grid grid-cols-[120px_1fr_32px] items-center gap-3 text-[14px]">
                  <span className="truncate">{t.name}</span>
                  <Bar value={t.count} max={tech.data.current[0].count} tone={i < 3 ? "marigold" : "forest"} height={7} delay={i * 0.04} />
                  <span className="num text-right font-semibold">{t.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {sups.data && (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Average groups per supervisor" value={sups.data.workload.average} />
            <Stat label="Highest load" value={sups.data.workload.max} />
            <Stat label="Lowest load" value={sups.data.workload.min} />
            <Stat label="Supervisors without groups" value={sups.data.workload.withoutGroups} tone={sups.data.workload.withoutGroups ? "warn" : undefined} />
          </div>
          <Panel title="Supervisors" bodyClassName="p-0 pt-3">
            <Table head={["Supervisor", "Dept", "Current groups", "Average progress", "At risk", "Completed", "Average grade"]} minWidth={860}>
              {sups.data.supervisors.map((s) => (
                <Tr key={s.id}>
                  <Td first>
                    <p className="font-medium">{s.name}</p>
                    <p className="truncate text-[12.5px] text-ink-3">{s.researchAreas.slice(0, 3).join(", ")}</p>
                  </Td>
                  <Td>
                    <Badge>{s.department}</Badge>
                  </Td>
                  <Td className="num font-semibold">{s.currentGroups}</Td>
                  <Td>
                    {s.averageProgress != null ? (
                      <div className="flex w-32 items-center gap-2">
                        <Bar value={s.averageProgress} height={6} />
                        <span className="num text-[13px]">{s.averageProgress}%</span>
                      </div>
                    ) : (
                      <span className="text-ink-3">—</span>
                    )}
                  </Td>
                  <Td className={clsx("num", s.atRiskGroups ? "font-semibold text-risk" : "text-ink-3")}>{s.atRiskGroups}</Td>
                  <Td className="num">{s.completedGroups}</Td>
                  <Td last className="num">
                    {s.averageGrade != null ? `${s.averageGrade}%` : <span className="text-ink-3">—</span>}
                  </Td>
                </Tr>
              ))}
            </Table>
          </Panel>
        </>
      )}
    </>
  );
}
