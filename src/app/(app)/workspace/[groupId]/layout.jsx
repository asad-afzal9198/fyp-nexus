"use client";

// Frame of the project workspace: loads the group once and shows its header and tabs

import clsx from "clsx";
import Link from "next/link";
import { use, useEffect } from "react";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Lightbulb, GitPullRequestArrow, LayoutGrid, FileText, ListTodo, FileUp, CalendarCheck, MessagesSquare, PieChart, Github, NotebookPen } from "lucide-react";
import { get } from "@/lib/api";
import { STATUS_LABEL } from "@/lib/journey";
import { prefetchPage } from "@/lib/prefetch";
import { usePrefetchLink } from "@/lib/usePrefetchLink";
import { WorkspaceContext } from "@/components/workspace/WorkspaceContext";
import { HealthBadge } from "@/components/ui/Badge";
import Badge from "@/components/ui/Badge";
import Bar from "@/components/ui/Bar";
import ScrollRow from "@/components/ui/ScrollRow";
import { AvatarStack } from "@/components/ui/Avatar";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { ErrorState } from "@/components/ui/States";

export default function WorkspaceLayout({ children, params }) {
  const { groupId } = use(params);
  const pathname = usePathname();
  const q = useQuery({ queryKey: ["group", groupId, "overview"], queryFn: () => get(`/groups/${groupId}`) });
  const qc = useQueryClient();
  const prefetch = usePrefetchLink();

  // The tab below only mounts once the overview is here, so start its request now
  // instead of after. Tab changes are covered by the tab's own query.
  useEffect(() => {
    if (q.isLoading) prefetchPage(qc, pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId]);

  if (q.isLoading) return <DashboardSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;

  const { group, statusColor, myAccess, openSuggestions } = q.data;
  // An archived project can be read but not changed, so the tabs hide their forms
  const archived = group.status === "ARCHIVED";
  const base = `/workspace/${groupId}`;
  // Tabs of the workspace; "hide" removes the ones this person may not open
  const tabs = [
    { href: base, label: "Overview", icon: LayoutGrid, exact: true },
    { href: `${base}/proposal`, label: "Proposal", icon: FileText },
    { href: `${base}/tasks`, label: "Tasks", icon: ListTodo },
    { href: `${base}/submissions`, label: "Submissions", icon: FileUp },
    { href: `${base}/meetings`, label: "Meetings", icon: CalendarCheck, hide: ["panel", "leader"].includes(myAccess) },
    { href: `${base}/suggestions`, label: "Suggestions", icon: Lightbulb, count: openSuggestions, hide: myAccess === "panel" },
    { href: `${base}/chat`, label: "Chat", icon: MessagesSquare, hide: !["member", "supervisor"].includes(myAccess) },
    { href: `${base}/requests`, label: "Requests", icon: GitPullRequestArrow, hide: ["panel", "leader"].includes(myAccess) },
    { href: `${base}/contribution`, label: "Contribution", icon: PieChart },
    { href: `${base}/github`, label: "GitHub", icon: Github },
    { href: `${base}/notes`, label: "My notes", icon: NotebookPen, hide: myAccess !== "supervisor" },
  ].filter((t) => !t.hide);

  return (
    <WorkspaceContext.Provider value={{ ...q.data, myAccess: archived ? "archive" : myAccess, role: myAccess, archived, groupId, refetch: q.refetch }}>
      <motion.header className="mb-5" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[13px] text-ink-2">
              {group.name}
              {group.supervisor && <> with {group.supervisor.name}</>}
            </p>
            <h1 className="mt-0.5 text-[26px] font-semibold leading-tight [text-wrap:balance] sm:text-[30px]">{group.projectTitle || "Project workspace"}</h1>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <Badge tone="forest">{STATUS_LABEL[group.status]}</Badge>
              <HealthBadge color={statusColor} />
              {myAccess === "panel" && <Badge>Viewing as evaluator</Badge>}
              {myAccess === "leader" && <Badge>Viewing as leadership</Badge>}
              {myAccess === "admin" && <Badge>Viewing as coordinator</Badge>}
            </div>
          </div>
          <div className="flex items-center gap-5">
            <AvatarStack people={group.members.map((m) => m.user)} size={34} />
            <div className="w-36">
              <div className="mb-1 flex justify-between text-[12.5px] text-ink-2">
                <span>Progress</span>
                <span className="num font-semibold text-ink">{group.progress}%</span>
              </div>
              <Bar value={group.progress} tone="marigold" height={7} />
            </div>
          </div>
        </div>
      </motion.header>

      <nav className="sticky top-16 z-20 -mx-4 mb-6 border-b border-line bg-paper/90 px-4 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10" aria-label="Workspace">
        <ScrollRow current={pathname} className="-mx-2 2xl:gap-2">
          {tabs.map((t) => {
            const active = t.exact ? pathname === t.href : pathname.startsWith(t.href);
            const Icon = t.icon;
            return (
              <li key={t.href}>
                <Link
                  href={t.href}
                  prefetch
                  {...prefetch(t.href)}
                  aria-current={active ? "page" : undefined}
                  className={clsx("relative flex items-center gap-1.5 whitespace-nowrap px-2 py-3 text-[14px] transition-colors", active ? "font-medium text-ink" : "text-ink-2 hover:text-ink")}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {t.label}
                  {t.count > 0 && <span className="num rounded-full bg-marigold-tint px-1.5 text-[11.5px] font-semibold text-marigold-deep" aria-label={`${t.count} open`}>{t.count}</span>}
                  {active && <motion.span layoutId="ws-tab" className="absolute inset-x-2 bottom-0 h-[2.5px] rounded-full bg-forest" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
                </Link>
              </li>
            );
          })}
        </ScrollRow>
      </nav>

      {archived && (
        <p className="mb-5 flex items-center gap-2.5 rounded-panel border border-line bg-surface px-4 py-3 text-sm text-ink-2">
          <Archive className="h-4 w-4 shrink-0" aria-hidden="true" /> This project is archived. You can read everything, but nothing can be changed.
        </p>
      )}
      {children}
    </WorkspaceContext.Provider>
  );
}
