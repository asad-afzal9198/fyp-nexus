"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Lightbulb, Users } from "lucide-react";
import { get } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { plural } from "@/lib/format";
import { STATUS_LABEL } from "@/lib/journey";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Bar from "@/components/ui/Bar";
import Badge, { HealthBadge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Field";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

// Every active group in this leader's scope. Opening one shows its suggestions.
export default function LeadershipGroupsPage() {
  const { user } = useAuth();
  const q = useQuery({ queryKey: ["leadership", "groups"], queryFn: () => get("/leadership/groups") });
  const [search, setSearch] = useState("");
  if (q.isLoading) return <DashboardSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;

  const term = search.trim().toLowerCase();
  const groups = q.data.groups.filter((g) => [g.name, g.projectTitle, g.supervisor?.name].some((v) => v?.toLowerCase().includes(term)));
  const isHod = user.role === "HOD";

  return (
    <>
      <PageHeader title="Groups" subtitle={isHod ? "Open a group to see its work and suggest what it could add or improve" : "Active project groups and their progress"} />
      {q.data.groups.length === 0 ? (
        <Panel>
          <EmptyState icon={Users} title="No active groups" text="Groups show up here once a session is running." />
        </Panel>
      ) : (
        <>
          <div className="mb-5 max-w-md">
            <Input name="search" aria-label="Search groups" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by group, project or supervisor" />
          </div>
          {groups.length === 0 && <p className="text-ink-2">No group matches "{search}".</p>}
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {groups.map((g) => (
              <li key={g.id}>
                <Link href={`/workspace/${g.id}/suggestions`} className="block h-full panel p-5 panel-link">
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
                    <Bar value={g.progress} className="flex-1" />
                    <span className="num text-[14px] font-semibold">{g.progress}%</span>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px]">
                    <span className="text-ink-3">{g.supervisor ? `Supervisor: ${g.supervisor.name}` : "No supervisor"}</span>
                    <Badge>{STATUS_LABEL[g.status]}</Badge>
                    {g.openSuggestions > 0 && (
                      <Badge tone="marigold">
                        <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" /> {plural(g.openSuggestions, "open suggestion")}
                      </Badge>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
