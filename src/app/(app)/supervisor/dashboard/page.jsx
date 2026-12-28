"use client";

// Supervisor dashboard: all groups, with those that need help first

import Link from "next/link";
import clsx from "clsx";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { Inbox, FileCheck2, CalendarCheck, AlertTriangle, Users, Clock, CalendarClock } from "lucide-react";
import { get } from "@/lib/api";
import { usePrefetchLink } from "@/lib/usePrefetchLink";
import { fmtAgo, fmtShort, dueLabel } from "@/lib/format";
import { STATUS_LABEL } from "@/lib/journey";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Bar from "@/components/ui/Bar";
import { HealthBadge } from "@/components/ui/Badge";
import RiskNote from "@/components/ui/RiskNote";
import { AvatarStack } from "@/components/ui/Avatar";
import { Stat } from "@/components/ui/Stat";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

// Colour of the card edge for each health status
const EDGE = { green: "bg-ok", amber: "bg-warn", red: "bg-risk" };

export default function SupervisorDashboard() {
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ["supervisor", "dashboard"], queryFn: () => get("/supervisor/dashboard") });

  if (isLoading) return <DashboardSkeleton />;
  if (isError) return <ErrorState error={error} onRetry={refetch} />;

  const { groups, summary, capacity } = data;
  const full = capacity.available === 0;

  return (
    <>
      <PageHeader
        title="Your groups"
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-3">
            <span>
              {capacity.current} of {capacity.max} supervision slots used
            </span>
            <span className="inline-block w-28">
              <Bar value={capacity.current} max={capacity.max} tone={full ? "warn" : "forest"} height={6} />
            </span>
          </span>
        }
        actions={<Button href="/supervisor/broadcast" variant="outline">Message all groups</Button>}
      />

      {summary.pendingRequests > 0 && (
        <Link href="/supervisor/requests" className="mb-5 flex items-center gap-3 rounded-panel border border-marigold/40 bg-marigold-tint px-4 py-3 text-sm transition-colors hover:border-marigold">
          <Inbox className="h-4 w-4 text-marigold-deep" aria-hidden="true" />
          <span className="flex-1">
            <strong>{summary.pendingRequests}</strong> group{summary.pendingRequests > 1 ? "s are" : " is"} waiting for your answer on supervision.
          </span>
          <span className="font-medium text-marigold-deep">Review requests</span>
        </Link>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Groups" value={summary.totalGroups} icon={Users} />
        <Stat label="Need attention" value={summary.needAttention} icon={AlertTriangle} tone={summary.needAttention ? "warn" : undefined} />
        <Stat label="Submissions to review" value={summary.pendingReviews} icon={FileCheck2} tone={summary.pendingReviews ? "marigold" : undefined} />
        <Stat label="Meeting logs to approve" value={summary.pendingMeetings} icon={CalendarCheck} />
      </div>

      {groups.length === 0 ? (
        <Panel>
          <EmptyState
            icon={Users}
            title="No groups yet"
            text="When you accept a supervision request, the group appears here with its progress and deadlines."
            action={<Button href="/supervisor/requests">See requests</Button>}
          />
        </Panel>
      ) : (
        <>
          <h2 className="mb-3 text-[17px] font-semibold">Sorted by who needs you most</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {groups.map((g, i) => (
              <motion.div key={g.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i, duration: 0.3 }}>
                <GroupCard g={g} />
              </motion.div>
            ))}
          </div>
        </>
      )}
    </>
  );
}

// Card of one group: progress, risk and waiting work
function GroupCard({ g }) {
  const prefetch = usePrefetchLink();
  return (
    <Link href={`/workspace/${g.id}`} {...prefetch(`/workspace/${g.id}`)} className="group relative block overflow-hidden panel p-5 panel-link">
      <span className={clsx("absolute inset-y-0 left-0 w-1", EDGE[g.statusColor])} aria-hidden="true" />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] text-ink-2">{g.name}</p>
          <h3 className="mt-0.5 line-clamp-2 text-[17px] font-semibold leading-snug group-hover:text-forest">{g.projectTitle || "Title pending"}</h3>
        </div>
        <HealthBadge color={g.statusColor} />
      </div>

      <div className="mt-4 flex items-center gap-3">
        <Bar value={g.progress} tone={g.statusColor === "red" ? "risk" : "forest"} className="flex-1" />
        <span className="num w-11 text-right text-[15px] font-semibold">{g.progress}%</span>
      </div>
      <p className="mt-1 text-[12.5px] text-ink-3">{STATUS_LABEL[g.status]}</p>
      {g.statusColor !== "green" && <RiskNote score={g.riskScore} reasons={g.riskReasons} className="mt-3" />}

      <div className="mt-4 flex items-center justify-between gap-3">
        <AvatarStack people={g.members} size={28} />
        <div className="flex flex-wrap justify-end gap-x-4 gap-y-1 text-[13px]">
          {g.overdueTasks > 0 && (
            <span className="inline-flex items-center gap-1 font-medium text-risk">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> {g.overdueTasks} overdue
            </span>
          )}
          {g.pendingReviews > 0 && (
            <span className="inline-flex items-center gap-1 text-marigold-deep">
              <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" /> {g.pendingReviews} to review
            </span>
          )}
          <span className="inline-flex items-center gap-1 text-ink-3">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" /> {fmtAgo(g.lastActivityAt)}
          </span>
        </div>
      </div>

      {g.nextDeadline && (
        <div className="mt-4 flex items-center gap-2 rounded-tile bg-paper px-3 py-2 text-[13px] text-ink-2">
          <CalendarClock className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
          <span className="flex-1 truncate">
            {g.nextDeadline.title}, {fmtShort(g.nextDeadline.dueDate)}
          </span>
          <span className="text-ink-3">{dueLabel(g.nextDeadline.dueDate).replace("Due ", "")}</span>
        </div>
      )}
    </Link>
  );
}
