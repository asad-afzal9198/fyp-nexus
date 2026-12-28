"use client";

// Student dashboard: progress, next deadline, supervisor, own tasks and team contribution

import Link from "next/link";
import clsx from "clsx";
import { useQuery } from "@tanstack/react-query";
import { differenceInCalendarDays } from "date-fns";
import { CalendarClock, ListTodo, MessageCircle, Users, Mail, Compass, FileText, ArrowUpRight } from "lucide-react";
import { get } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { greeting, fmtDate, dueLabel, isOverdue } from "@/lib/format";
import { stationIndex, STATUS_LABEL } from "@/lib/journey";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Bar from "@/components/ui/Bar";
import ProgressRing from "@/components/ui/ProgressRing";
import JourneyRail from "@/components/ui/JourneyRail";
import { Avatar } from "@/components/ui/Avatar";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { CountUp } from "@/components/ui/Stat";

// Colour and label for each proposal status
const PROPOSAL = {
  DRAFT: { tone: "neutral", label: "Draft" },
  SUBMITTED: { tone: "marigold", label: "Under review" },
  REVISION_REQUIRED: { tone: "warn", label: "Needs revision" },
  APPROVED: { tone: "ok", label: "Approved" },
  REJECTED: { tone: "risk", label: "Rejected" },
};

// Loads the dashboard, then the contribution once the group has a supervisor
export default function StudentDashboard() {
  const { user } = useAuth();
  const dash = useQuery({ queryKey: ["student", "dashboard"], queryFn: () => get("/student/dashboard") });
  const group = dash.data?.group;
  const contribution = useQuery({
    queryKey: ["group", group?.id, "contribution"],
    queryFn: () => get(`/groups/${group.id}/contribution`),
    // Runs only when the group has a supervisor
    enabled: !!group?.supervisorId,
  });

  if (dash.isLoading) return <DashboardSkeleton />;
  if (dash.isError) return <ErrorState error={dash.error} onRetry={dash.refetch} />;

  const d = dash.data;
  const firstName = user.name.split(" ")[0];

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${firstName}`}
        subtitle={d.session ? `${d.session.name} session` : "No active FYP session in your department yet"}
        actions={group?.supervisorId && <Button href="/student/workspace" variant="outline">Open workspace</Button>}
      />

      {d.pendingInvites > 0 && (
        <Link href="/student/group" className="mb-5 flex items-center gap-3 rounded-panel border border-marigold/40 bg-marigold-tint px-4 py-3 text-sm transition-colors hover:border-marigold">
          <Mail className="h-4 w-4 text-marigold-deep" aria-hidden="true" />
          <span className="flex-1">
            You have <strong>{d.pendingInvites}</strong> group invitation{d.pendingInvites > 1 ? "s" : ""} waiting.
          </span>
          <span className="font-medium text-marigold-deep">Review</span>
        </Link>
      )}

      {!group ? (
        <Panel>
          <EmptyState
            icon={Users}
            title="Start by forming your group"
            text="Create a group and invite your teammates by roll number. Once your group is complete, you can request a supervisor."
            action={<Button href="/student/group">Create a group</Button>}
          />
        </Panel>
      ) : (
        <div className="space-y-5">
          {/* Where the group is on the journey */}
          <Panel>
            <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[13px] text-ink-2">{group.name}</p>
                <h2 className="mt-0.5 text-[21px] font-semibold leading-snug">{group.projectTitle || "Project title not set yet"}</h2>
              </div>
              <Badge tone="forest">{STATUS_LABEL[group.status]}</Badge>
            </div>
            <JourneyRail current={stationIndex(group.status)} />
          </Panel>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-[auto_1fr_1fr]">
            <Panel bodyClassName="flex flex-col items-center justify-center gap-2 px-8 py-6">
              <ProgressRing value={group.progress} label="complete" sublabel="project complete" />
              <p className="text-[13px] text-ink-2">Project progress</p>
            </Panel>

            <NextDeadline milestone={d.nextMilestone} />

            <Panel title="Supervisor">
              {group.supervisor ? (
                <div className="flex h-full flex-col">
                  <div className="flex items-center gap-3">
                    <Avatar name={group.supervisor.name} src={group.supervisor.avatarUrl} size={48} />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{group.supervisor.name}</p>
                      <p className="truncate text-[13px] text-ink-2">{group.supervisor.supervisorProfile?.designation || "Supervisor"}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {group.supervisor.supervisorProfile?.researchAreas?.slice(0, 3).map((a) => (
                      <Badge key={a}>{a}</Badge>
                    ))}
                  </div>
                  <Button href="/student/workspace" variant="outline" size="sm" className="mt-4 self-start">
                    <MessageCircle className="h-4 w-4" aria-hidden="true" /> Message
                  </Button>
                </div>
              ) : (
                <div className="text-sm text-ink-2">
                  <p>No supervisor yet.</p>
                  <Button href="/student/supervisors" size="sm" className="mt-3">
                    <Compass className="h-4 w-4" aria-hidden="true" /> Find a supervisor
                  </Button>
                </div>
              )}
            </Panel>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.25fr_1fr]">
            <Panel
              title="My open tasks"
              action={
                d.overdueTasks > 0 ? (
                  <Badge tone="risk" dot>
                    {d.overdueTasks} overdue
                  </Badge>
                ) : null
              }
            >
              {d.myOpenTasks.length === 0 ? (
                <EmptyState icon={ListTodo} title="Nothing assigned to you" text="Tasks your supervisor or teammates assign to you will appear here." />
              ) : (
                <ul className="-mx-2">
                  {d.myOpenTasks.map((t) => {
                    const late = isOverdue(t.dueDate);
                    return (
                      <li key={t.id} className="flex items-center gap-3 rounded-tile px-2 py-2.5 hover:bg-paper">
                        <span className={clsx("h-2 w-2 shrink-0 rounded-full", late ? "bg-risk" : t.status === "IN_PROGRESS" ? "bg-marigold" : "bg-line-strong")} aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate text-[14.5px]">{t.title}</span>
                        <span className={clsx("shrink-0 text-[13px]", late ? "font-medium text-risk" : "text-ink-3")}>{dueLabel(t.dueDate)}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>

            <Panel
              title="Team contribution"
              action={
                d.proposalStatus && (
                  <Link href="/student/proposal" className="inline-flex items-center gap-1.5 text-[13px] text-ink-2 hover:text-ink">
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" /> Proposal
                    <Badge tone={PROPOSAL[d.proposalStatus].tone}>{PROPOSAL[d.proposalStatus].label}</Badge>
                  </Link>
                )
              }
            >
              {!group.supervisorId ? (
                <p className="text-sm text-ink-2">Contribution tracking starts once a supervisor accepts your group.</p>
              ) : contribution.isLoading ? (
                <div className="space-y-4">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="h-9 animate-pulse rounded-tile bg-line/50" />
                  ))}
                </div>
              ) : (
                <ul className="space-y-4">
                  {contribution.data?.members.map((m, i) => (
                    <li key={m.user.id}>
                      <div className="mb-1.5 flex items-center gap-2.5">
                        <Avatar name={m.user.name} size={26} />
                        <span className="flex-1 truncate text-[14px]">
                          {m.user.name}
                          {m.user.id === user.id && <span className="text-ink-3"> (you)</span>}
                        </span>
                        <span className="num text-[15px] font-semibold">{m.sharePercent}%</span>
                      </div>
                      <Bar value={m.sharePercent} tone={m.user.id === user.id ? "marigold" : "forest"} delay={i * 0.08} />
                      <p className="mt-1 text-[12.5px] text-ink-3">
                        {m.tasks.completed} of {m.tasks.assigned} tasks done, {m.commits} commits
                        {m.tasks.overdue > 0 && <span className="text-risk">, {m.tasks.overdue} overdue</span>}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </div>
      )}
    </>
  );
}

// Days left until the next milestone; red in the last three days
function NextDeadline({ milestone }) {
  if (!milestone) {
    return (
      <Panel title="Next deadline">
        <p className="text-sm text-ink-2">No upcoming milestones.</p>
      </Panel>
    );
  }
  const days = Math.max(0, differenceInCalendarDays(new Date(milestone.dueDate), new Date()));
  const urgent = days <= 3;
  return (
    <Panel title="Next deadline" action={<CalendarClock className="h-4 w-4 text-ink-3" aria-hidden="true" />}>
      <div className="flex items-end gap-2">
        <span className={clsx("num text-[56px] font-semibold leading-none", urgent ? "text-risk" : "text-forest")}>
          <CountUp value={days} />
        </span>
        <span className="mb-1.5 text-ink-2">{days === 1 ? "day left" : "days left"}</span>
      </div>
      <p className="mt-3 font-medium">{milestone.title}</p>
      <p className="text-[13px] text-ink-2">
        Due {fmtDate(milestone.dueDate)}
        {milestone.weightage ? `, worth ${milestone.weightage}% of marks` : ""}
      </p>
      <Link href="/student/workspace" className="mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-forest hover:underline">
        Submit work <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </Panel>
  );
}
