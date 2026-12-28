"use client";

// GitHub: commits of the group and who made them

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { isSameDay, format } from "date-fns";
import { Github, RefreshCw, GitCommitHorizontal, ExternalLink } from "lucide-react";
import { api, get } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import { fmtAgo } from "@/lib/format";
import { useWorkspace } from "@/components/workspace/WorkspaceContext";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Bar from "@/components/ui/Bar";
import { Avatar } from "@/components/ui/Avatar";
import { Skeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

export default function GithubPage() {
  const { groupId, myAccess } = useWorkspace();
  const q = useQuery({ queryKey: ["group", groupId, "commits"], queryFn: () => get(`/groups/${groupId}/commits`) });
  const sync = useAction(() => api.post(`/groups/${groupId}/commits/sync`), { invalidate: [["group", groupId]] });

  // Counts the commits of each author, highest first
  const byAuthor = useMemo(() => {
    const map = new Map();
    for (const c of q.data?.commits || []) {
      const k = c.user?.name || c.authorUsername;
      map.set(k, (map.get(k) || 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [q.data]);

  if (q.isLoading) return <Skeleton className="h-96" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const { githubRepoUrl, commits } = q.data;

  if (!githubRepoUrl) {
    return (
      <Panel>
        <EmptyState
          icon={Github}
          title="No repository linked"
          text="Link your GitHub repository on the group page. Commits then sync every few hours and count toward each member's contribution."
          action={myAccess === "member" && <Button href="/student/group">Link repository</Button>}
        />
      </Panel>
    );
  }

  const peak = byAuthor[0]?.[1] || 1;
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <Panel
        title="Recent commits"
        action={
          ["member", "supervisor"].includes(myAccess) && (
            <Button variant="outline" size="sm" onClick={() => sync.mutate()} loading={sync.isPending}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" /> Sync now
            </Button>
          )
        }
      >
        {commits.length === 0 ? (
          <p className="text-sm text-ink-2">No commits synced yet. Use "Sync now", or wait for the automatic sync.</p>
        ) : (
          <ol>
            {commits.map((c, i) => {
              const d = new Date(c.committedAt);
              const newDay = i === 0 || !isSameDay(new Date(commits[i - 1].committedAt), d);
              return (
                <li key={c.sha}>
                  {newDay && <p className="mb-2 mt-4 text-[12.5px] font-medium text-ink-3 first:mt-0">{format(d, "EEEE, d MMMM")}</p>}
                  <div className="flex items-start gap-3 border-l-2 border-line py-2 pl-4">
                    <GitCommitHorizontal className="-ml-[27px] mt-0.5 h-5 w-5 shrink-0 rounded-full bg-surface text-ink-3" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px]">{c.message}</p>
                      <p className="text-[12.5px] text-ink-3">
                        {c.user?.name || c.authorUsername}
                        {!c.user && " (not matched to a member)"}, {format(d, "h:mm a")}
                      </p>
                    </div>
                    <code className="shrink-0 rounded bg-paper px-1.5 py-0.5 font-mono text-[12px] text-ink-2">{c.sha.slice(0, 7)}</code>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Panel>

      <div className="space-y-5">
        <Panel title="Repository">
          <a href={githubRepoUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 break-all text-[14px] font-medium text-forest hover:underline">
            <Github className="h-4 w-4 shrink-0" aria-hidden="true" />
            {githubRepoUrl.replace(/^https?:\/\/github\.com\//, "")}
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </a>
          {commits[0] && <p className="mt-2 text-[13px] text-ink-3">Last commit {fmtAgo(commits[0].committedAt)}</p>}
        </Panel>
        {byAuthor.length > 0 && (
          <Panel title="Commits by author">
            <ul className="space-y-3">
              {byAuthor.map(([name, n], i) => (
                <li key={name}>
                  <div className="mb-1 flex items-center gap-2 text-[14px]">
                    <Avatar name={name} size={22} />
                    <span className="flex-1 truncate">{name}</span>
                    <span className="num font-semibold">{n}</span>
                  </div>
                  <Bar value={n} max={peak} delay={i * 0.05} height={6} />
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </div>
  );
}
