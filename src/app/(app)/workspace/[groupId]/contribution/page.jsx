"use client";

// Contribution: compares the finished work of the members

import clsx from "clsx";
import { useQuery } from "@tanstack/react-query";
import { get } from "@/lib/api";
import { ShareDonut, TaskBars } from "@/components/charts/lazy";
import { MEMBER_COLORS as COLORS } from "@/components/charts/colors";
import { useWorkspace } from "@/components/workspace/WorkspaceContext";
import Panel from "@/components/ui/Panel";
import { Avatar } from "@/components/ui/Avatar";
import { Skeleton } from "@/components/ui/Loader";
import { ErrorState } from "@/components/ui/States";

export default function ContributionPage() {
  const { groupId } = useWorkspace();
  const q = useQuery({ queryKey: ["group", groupId, "contribution"], queryFn: () => get(`/groups/${groupId}/contribution`) });
  if (q.isLoading) return <Skeleton className="h-96" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;

  const members = q.data.members;
  const first = (n) => n.split(" ")[0];
  const share = members.map((m) => ({ name: m.user.name, value: m.sharePercent }));
  // Rows for the chart, one per member
  const tasks = members.map((m) => ({ name: first(m.user.name), "On time": m.tasks.onTime, Late: m.tasks.late, Overdue: m.tasks.overdue, "In progress": Math.max(0, m.tasks.assigned - m.tasks.completed - m.tasks.overdue) }));
  const max = Math.max(...members.map((m) => m.sharePercent));
  const min = Math.min(...members.map((m) => m.sharePercent));
  // A gap of 35 points or more shows a warning
  const imbalanced = members.length > 1 && max - min >= 35;

  return (
    <div className="space-y-5">
      {imbalanced && (
        <p className="rounded-panel border border-warn/30 bg-warn-tint/60 px-4 py-3 text-sm">
          Work is unevenly shared: the gap between the most and least active member is {max - min} percentage points.
        </p>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <Panel title="Share of completed work" action={<span className="text-[12px] text-ink-3">Completed tasks + commits</span>}>
          <div className="relative h-[240px]">
            <ShareDonut data={share} />
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
              <div>
                <p className="num text-[26px] font-semibold leading-none">{members.length}</p>
                <p className="text-[12px] text-ink-3">members</p>
              </div>
            </div>
          </div>
          <ul className="mt-3 space-y-2">
            {members.map((m, i) => (
              <li key={m.user.id} className="flex items-center gap-2 text-[14px]">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} aria-hidden="true" />
                <span className="flex-1 truncate">{m.user.name}</span>
                <span className="num font-semibold">{m.sharePercent}%</span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Tasks by member">
          <TaskBars data={tasks} />
        </Panel>
      </div>

      <Panel title="Details" bodyClassName="p-0 pt-3">
        <div className="scroll-hint scrollbar-thin relative overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="whitespace-nowrap border-b border-line bg-forest-mist/35 text-[12.5px] text-ink-2">
                <th className="px-5 py-2.5 font-medium">Member</th>
                {["Tasks done", "Verified", "Overdue", "Submissions", "Commits", "Messages", "Meetings logged"].map((h) => (
                  <th key={h} className="px-3 py-2.5 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.user.id} className="border-b border-line/70 last:border-0">
                  <td className="px-5 py-3">
                    <span className="flex items-center gap-2.5">
                      <Avatar name={m.user.name} size={28} />
                      <span className="font-medium">{m.user.name}</span>
                    </span>
                  </td>
                  <td className="num px-3 py-3">
                    {m.tasks.completed}/{m.tasks.assigned}
                  </td>
                  <td className="num px-3 py-3">{m.tasks.verified}</td>
                  <td className={clsx("num px-3 py-3", m.tasks.overdue && "font-semibold text-risk")}>{m.tasks.overdue}</td>
                  <td className="num px-3 py-3">{m.submissions}</td>
                  <td className="num px-3 py-3">{m.commits}</td>
                  <td className="num px-3 py-3">{m.messages}</td>
                  <td className="num px-3 py-3">{m.meetingsLogged}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
