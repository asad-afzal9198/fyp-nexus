"use client";

// Projects needing attention: red means at risk, amber means it needs attention

import Link from "next/link";
import clsx from "clsx";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, AlertTriangle, Clock } from "lucide-react";
import { get } from "@/lib/api";
import { fmtAgo, plural } from "@/lib/format";
import { STATUS_LABEL } from "@/lib/journey";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Bar from "@/components/ui/Bar";
import Badge, { HealthBadge } from "@/components/ui/Badge";
import RiskNote from "@/components/ui/RiskNote";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

export default function AtRiskPage() {
  const q = useQuery({ queryKey: ["leadership", "at-risk"], queryFn: () => get("/leadership/at-risk") });
  if (q.isLoading) return <DashboardSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const groups = q.data.groups;
  const red = groups.filter((g) => g.statusColor === "red").length;

  return (
    <>
      <PageHeader title="Projects needing attention" subtitle={`${red} at risk and ${groups.length - red} needing attention, from overdue work, inactivity and the AI risk model`} />
      {groups.length === 0 ? (
        <Panel>
          <EmptyState icon={CheckCircle2} title="Every project is on track" />
        </Panel>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {groups.map((g, i) => (
            <motion.li key={g.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 10) * 0.04 }}>
              <Link href={`/workspace/${g.id}`} className="relative block overflow-hidden panel p-5 panel-link">
                <span className={clsx("absolute inset-y-0 left-0 w-1", g.statusColor === "red" ? "bg-risk" : "bg-warn")} aria-hidden="true" />
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13px] text-ink-2">
                      {g.name}, {g.department.code}
                    </p>
                    <h2 className="line-clamp-2 text-[16px] font-semibold">{g.projectTitle || "Title pending"}</h2>
                  </div>
                  <HealthBadge color={g.statusColor} />
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <Bar value={g.progress} tone={g.statusColor === "red" ? "risk" : "warn"} className="flex-1" />
                  <span className="num text-[14px] font-semibold">{g.progress}%</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
                  {g.overdueTasks > 0 && (
                    <span className="inline-flex items-center gap-1 font-medium text-risk">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      {plural(g.overdueTasks, "overdue task")}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 text-ink-3">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    Active {fmtAgo(g.lastActivityAt)}
                  </span>
                  <span className="text-ink-3">{g.supervisor ? `Supervisor: ${g.supervisor.name}` : "No supervisor"}</span>
                  <Badge>{STATUS_LABEL[g.status]}</Badge>
                </div>
                <RiskNote score={g.riskScore} reasons={g.riskReasons} className="mt-3" />
              </Link>
            </motion.li>
          ))}
        </ul>
      )}
    </>
  );
}
