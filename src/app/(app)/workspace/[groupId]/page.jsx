"use client";

// Workspace overview: milestones, group details and latest activity

import clsx from "clsx";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { Check, Clock, AlertTriangle, RotateCcw, Upload, ListTodo, GitCommitHorizontal, CalendarCheck, FileText } from "lucide-react";
import { get } from "@/lib/api";
import { fmtDate, fmtAgo, dueLabel } from "@/lib/format";
import { useWorkspace } from "@/components/workspace/WorkspaceContext";
import Panel from "@/components/ui/Panel";
import Badge from "@/components/ui/Badge";
import ProgressRing from "@/components/ui/ProgressRing";
import { Avatar } from "@/components/ui/Avatar";
import { Skeleton } from "@/components/ui/Loader";

// Icon, colour and label for each milestone status
const MILESTONE = {
  ACCEPTED: { icon: Check, ring: "bg-ok text-white", label: "Accepted", tone: "ok" },
  SUBMITTED: { icon: Clock, ring: "bg-marigold text-ink", label: "Waiting for review", tone: "marigold" },
  REVISION_REQUESTED: { icon: RotateCcw, ring: "bg-warn text-white", label: "Revision requested", tone: "warn" },
  OVERDUE: { icon: AlertTriangle, ring: "bg-risk text-white", label: "Not submitted", tone: "risk" },
  UPCOMING: { icon: null, ring: "border-2 border-line-strong bg-surface text-ink-3", label: null, tone: "neutral" },
};
const ACTIVITY_ICON = { task: ListTodo, task_done: Check, submission: Upload, meeting: CalendarCheck, commit: GitCommitHorizontal, proposal: FileText };

export default function WorkspaceOverview() {
  const { groupId, group, milestones, overdueTasks } = useWorkspace();
  const activity = useQuery({ queryKey: ["group", groupId, "activity"], queryFn: () => get(`/groups/${groupId}/activity`) });

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <Panel title="Milestones" action={<span className="text-[13px] text-ink-3">{group.session.name}</span>}>
        <ol className="relative">
          {milestones.map((m, i) => {
            // A submission status wins; otherwise the milestone is overdue or upcoming
            const key = m.submissionStatus || (m.isOverdue ? "OVERDUE" : "UPCOMING");
            const st = MILESTONE[key];
            const Icon = st.icon;
            const last = i === milestones.length - 1;
            return (
              <motion.li key={m.id} className="relative flex gap-4 pb-6 last:pb-0" initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }}>
                {!last && <span className={clsx("absolute left-[15px] top-8 h-[calc(100%-24px)] w-0.5", key === "ACCEPTED" ? "bg-ok/40" : "bg-line")} aria-hidden="true" />}
                <span className={clsx("relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full text-[13px] font-semibold", st.ring)}>
                  {Icon ? <Icon className="h-4 w-4" aria-hidden="true" /> : i + 1}
                </span>
                <div className="min-w-0 flex-1 pt-0.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium">{m.title}</p>
                    {m.weightage != null && <span className="text-[12.5px] text-ink-3">{m.weightage}% of marks</span>}
                  </div>
                  <p className="text-[13px] text-ink-2">
                    {m.extended && <span className="mr-1.5 text-ink-3 line-through">{fmtDate(m.originalDueDate)}</span>}
                    {fmtDate(m.dueDate)}
                    {m.extended && <span className="ml-1.5 rounded-full bg-marigold-tint px-1.5 py-px text-[11.5px] text-marigold-deep">extended</span>}
                    {key === "UPCOMING" && <span className="text-ink-3">, {dueLabel(m.dueDate).toLowerCase()}</span>}
                  </p>
                  {st.label && (
                    <Badge tone={st.tone} className="mt-1.5">
                      {st.label}
                    </Badge>
                  )}
                </div>
              </motion.li>
            );
          })}
        </ol>
      </Panel>

      <div className="space-y-5">
        <Panel bodyClassName="flex items-center gap-4 p-5 sm:gap-6">
          <ProgressRing value={group.progress} size={110} stroke={10} label="done" sublabel="project progress" />
          <dl className="flex-1 space-y-2.5 text-sm">
            <Fact label="Milestones accepted" value={`${milestones.filter((m) => m.submissionStatus === "ACCEPTED").length} of ${milestones.length}`} />
            <Fact label="Overdue tasks" value={overdueTasks} danger={overdueTasks > 0} />
            <Fact label="Last activity" value={fmtAgo(group.lastActivityAt)} />
          </dl>
        </Panel>

        <Panel title="Recent activity">
          {activity.isLoading ? (
            <Skeleton className="h-48" />
          ) : !activity.data?.activity.length ? (
            <p className="text-sm text-ink-2">Nothing yet. Tasks, submissions, meetings and commits will show up here.</p>
          ) : (
            <ul className="scrollbar-thin -mr-2 max-h-[420px] space-y-3.5 overflow-y-auto pr-2">
              {activity.data.activity.slice(0, 25).map((a, i) => {
                const Icon = ACTIVITY_ICON[a.type] || Clock;
                return (
                  <li key={i} className="flex gap-3">
                    <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-forest-mist text-forest">
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[14px] leading-snug">{a.text}</p>
                      <p className="text-[12px] text-ink-3">{fmtAgo(a.date)}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel title="Team">
          <ul className="space-y-3">
            {group.supervisor && <Person name={group.supervisor.name} sub={group.supervisor.supervisorProfile?.designation || "Supervisor"} tag="Supervisor" />}
            {group.members.map((m) => (
              <Person key={m.user.id} name={m.user.name} sub={m.user.studentProfile?.rollNumber} tag={m.isLeader ? "Leader" : null} />
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

// A label with its value
function Fact({ label, value, danger }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line/70 pb-2 last:border-0 last:pb-0">
      <dt className="text-ink-2">{label}</dt>
      <dd className={clsx("num whitespace-nowrap font-semibold", danger && "text-risk")}>{value}</dd>
    </div>
  );
}

// One person with name and role
function Person({ name, sub, tag }) {
  return (
    <li className="flex items-center gap-3">
      <Avatar name={name} size={34} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-medium">{name}</p>
        <p className="truncate text-[12.5px] text-ink-3">{sub}</p>
      </div>
      {tag && <Badge tone={tag === "Supervisor" ? "forest" : "marigold"}>{tag}</Badge>}
    </li>
  );
}
