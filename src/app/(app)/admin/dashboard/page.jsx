"use client";

// Coordinator dashboard: groups, students and supervisor workload of one session

import Link from "next/link";
import clsx from "clsx";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, FileText, GitBranch, Gauge, Users, Sparkles } from "lucide-react";
import { api, get } from "@/lib/api";
import { defaultSessionId } from "@/lib/sessions";
import { useAction } from "@/lib/useAction";
import { fmtDate, plural } from "@/lib/format";
import { STATIONS } from "@/lib/journey";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Bar from "@/components/ui/Bar";
import ProgressRing from "@/components/ui/ProgressRing";
import JourneyRail from "@/components/ui/JourneyRail";
import { Select } from "@/components/ui/Field";
import { Stat } from "@/components/ui/Stat";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

export default function AdminDashboard() {
  const sessions = useQuery({ queryKey: ["admin", "sessions"], queryFn: () => get("/admin/sessions") });
  const [picked, setSessionId] = useState("");
  const sessionId = picked || defaultSessionId(sessions.data?.sessions);

  const dash = useQuery({
    queryKey: ["admin", "dashboard", sessionId],
    queryFn: () => get("/admin/dashboard", { sessionId }),
    enabled: !!sessionId,
  });

  if (sessions.isLoading || (sessionId && dash.isLoading)) return <DashboardSkeleton />;
  if (sessions.isError) return <ErrorState error={sessions.error} onRetry={sessions.refetch} />;
  if (!sessions.data.sessions.length) {
    return (
      <Panel>
        <EmptyState icon={Users} title="No FYP sessions yet" text="Create a session with its milestones to open group formation for students." action={<Button href="/admin/sessions">Create a session</Button>} />
      </Panel>
    );
  }
  if (dash.isError) return <ErrorState error={dash.error} onRetry={dash.refetch} />;
  if (!dash.data) return <DashboardSkeleton />;

  const d = dash.data;
  const pipeline = STATIONS.map((s) => s.statuses.reduce((sum, st) => sum + (d.groups.byStatus[st] || 0), 0));
  const placedPct = d.students.total ? Math.round((d.students.inGroups / d.students.total) * 100) : 0;
  const deadlineProblem = d.allocationDeadlinePassed && d.groups.unallocated > 0;

  return (
    <>
      <PageHeader
        title={`${d.session.name} overview`}
        subtitle={`Supervisor allocation deadline: ${fmtDate(d.session.allocationDeadline)}`}
        actions={
          <>
          <RefreshRisk />
          <Select id="session" label="Session" value={sessionId} onChange={(e) => setSessionId(e.target.value)}>
            {sessions.data.sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.department ? ` (${s.department.code})` : ""}
                {s.status === "ACTIVE" ? ", active" : ""}
              </option>
            ))}
          </Select>
          </>
        }
      />

      {deadlineProblem && (
        <Link href="/admin/allocation" className="mb-5 flex items-center gap-3 rounded-panel border border-risk/30 bg-risk-tint px-4 py-3 text-sm transition-colors hover:border-risk/60">
          <AlertTriangle className="h-4 w-4 text-risk" aria-hidden="true" />
          <span className="flex-1">
            The allocation deadline has passed and <strong>{d.groups.unallocated}</strong> group{d.groups.unallocated > 1 ? "s still have" : " still has"} no supervisor.
          </span>
          <span className="font-medium text-risk">Assign supervisors</span>
        </Link>
      )}

      <Panel className="mb-5" title="Where the groups are" action={<span className="text-[13px] text-ink-3">{plural(d.groups.total, "group")}</span>}>
        <JourneyRail counts={pipeline} className="pt-2" />
      </Panel>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Proposals to approve" value={d.proposalsAwaitingApproval} icon={FileText} tone={d.proposalsAwaitingApproval ? "marigold" : undefined} hint="Endorsed by supervisors" />
        <Stat label="Without a supervisor" value={d.groups.unallocated} icon={GitBranch} tone={deadlineProblem ? "risk" : d.groups.unallocated ? "warn" : undefined} />
        <Stat label="At risk" value={d.groups.atRisk} icon={AlertTriangle} tone={d.groups.atRisk ? "risk" : undefined} hint={`${d.groups.needAttention} more need attention`} />
        <Stat label="Average progress" value={d.groups.averageProgress} suffix="%" icon={Gauge} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <Panel title="Students placed in groups">
          <div className="flex flex-col items-center gap-5 py-2 sm:flex-row sm:items-center">
            <ProgressRing value={placedPct} color="#12392D" label="in groups" sublabel="of students in groups" />
            <dl className="w-full space-y-3 text-sm">
              <Row label="Students in groups" value={d.students.inGroups} dot="bg-forest" />
              <Row label="Not in a group yet" value={d.students.withoutGroup} dot="bg-line-strong" />
              <Row label="Active students" value={d.students.total} />
            </dl>
          </div>
          {d.students.withoutGroup > 0 && (
            <Button href="/admin/users?role=STUDENT" variant="ghost" size="sm" className="mt-3 -ml-2">
              See students without a group
            </Button>
          )}
        </Panel>

        <Panel title="Supervisor workload" action={<span className="text-[13px] text-ink-3">groups / limit</span>}>
          {d.supervisorLoads.length === 0 ? (
            <p className="text-sm text-ink-2">No supervisors in this department yet.</p>
          ) : (
            <ul className="space-y-3.5">
              {d.supervisorLoads.map((s, i) => {
                const full = s.available === 0;
                return (
                  <li key={s.id} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3">
                    <span className="truncate text-[14px]">{s.name}</span>
                    <Bar value={s.current} max={s.max} tone={full ? "warn" : "forest"} delay={i * 0.05} />
                    <span className={clsx("num w-12 text-right text-[14px] font-semibold", full && "text-warn")}>
                      {s.current}/{s.max}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

// One line with a label and a value
function Row({ label, value, dot }) {
  return (
    <div className="flex items-center gap-2.5 border-b border-line/70 pb-2.5 last:border-0 last:pb-0">
      {dot && <span className={clsx("h-2.5 w-2.5 rounded-full", dot)} aria-hidden="true" />}
      <dt className="flex-1 text-ink-2">{label}</dt>
      <dd className="num text-[17px] font-semibold">{value}</dd>
    </div>
  );
}

// Recompute AI risk scores now instead of waiting for the 6-hourly job
function RefreshRisk() {
  const run = useAction(() => api.post("/admin/risk/refresh"), {
    success: (d) => (d.scored ? `AI risk updated for ${d.scored} groups: ${d.counts.high} high, ${d.counts.medium} medium` : "No active groups to score yet"),
    invalidate: [["admin"], ["supervisor"]],
  });
  return (
    <Button variant="outline" onClick={() => run.mutate()} loading={run.isPending} className="self-end">
      <Sparkles className="h-4 w-4" aria-hidden="true" /> Refresh AI risk
    </Button>
  );
}
