"use client";

// Suggestions: written by the head of department, marked as done by the group

import clsx from "clsx";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Lightbulb, RotateCcw, Trash2 } from "lucide-react";
import { api, get } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAction } from "@/lib/useAction";
import { fmtDate } from "@/lib/format";
import { useWorkspace } from "@/components/workspace/WorkspaceContext";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import { ConfirmDialog } from "@/components/ui/Modal";
import { Textarea } from "@/components/ui/Field";
import { Avatar } from "@/components/ui/Avatar";
import { Skeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

// Advice from the head of department. The students and supervisor read it and mark it done.
export default function SuggestionsPage() {
  const { groupId, myAccess, role, archived } = useWorkspace();
  const { user } = useAuth();
  const q = useQuery({ queryKey: ["group", groupId, "suggestions"], queryFn: () => get(`/groups/${groupId}/suggestions`), enabled: role !== "panel" });
  const [text, setText] = useState("");
  const [removing, setRemoving] = useState(null);
  const url = `/groups/${groupId}/suggestions`;
  const invalidate = [["group", groupId], ["leadership"]];
  // Sends a new suggestion
  const add = useAction(() => api.post(url, { content: text.trim() }), { success: "Suggestion sent to the group and supervisor", invalidate, onSuccess: () => setText("") });
  // Marks a suggestion as done, or opens it again
  const mark = useAction(({ id, done }) => api.patch(`${url}/${id}`, { done }), { success: (_, v) => (v.done ? "Marked as done" : "Opened again"), invalidate });
  const remove = useAction((id) => api.delete(`${url}/${id}`), { invalidate, onSuccess: () => setRemoving(null) });

  if (role === "panel") return <ErrorState error={{ response: { data: { message: "Suggestions are private to the group and its supervisor." } } }} />;
  if (q.isLoading) return <Skeleton className="h-72" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;

  const canWrite = user.role === "HOD" && !archived;
  const canMark = ["member", "supervisor"].includes(myAccess);
  const list = q.data.suggestions;

  return (
    <div className={canWrite ? "grid grid-cols-1 gap-5 lg:grid-cols-[360px_minmax(0,1fr)]" : "max-w-3xl"}>
      {canWrite && (
        <Panel title="New suggestion" className="self-start">
          <p className="mb-3 text-[13px] text-ink-2">The students and their supervisor see it and get a notification.</p>
          <Textarea name="suggestion" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} aria-label="Suggestion" placeholder="e.g. Add an offline mode, so it works in areas without internet." />
          <Button className="mt-3" onClick={() => add.mutate()} loading={add.isPending} disabled={!text.trim()}>
            Send suggestion
          </Button>
        </Panel>
      )}
      {list.length === 0 ? (
        <Panel>
          <EmptyState icon={Lightbulb} title="No suggestions yet" text={canWrite ? "Write what this group could add or improve in its project." : "Ideas from the head of department for this project will show up here."} />
        </Panel>
      ) : (
        <ul className="space-y-3">
          {list.map((s) => (
            <li key={s.id} className={clsx("panel p-5", s.doneAt && "bg-paper")}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={s.author.name} src={s.author.avatarUrl} size={34} />
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium">{s.author.name}</p>
                    <p className="text-[12.5px] text-ink-3">Head of department, {fmtDate(s.createdAt)}</p>
                  </div>
                </div>
                <Badge tone={s.doneAt ? "ok" : "marigold"}>{s.doneAt ? "Done" : "Open"}</Badge>
              </div>
              <p className="mt-3 max-w-[72ch] whitespace-pre-line break-words leading-relaxed">{s.content}</p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] text-ink-3">{s.doneAt && `Marked done${s.doneBy ? ` by ${s.doneBy.name}` : ""}, ${fmtDate(s.doneAt)}`}</span>
                <div className="flex gap-2">
                  {canMark && (
                    <Button size="sm" variant={s.doneAt ? "ghost" : "outline"} onClick={() => mark.mutate({ id: s.id, done: !s.doneAt })} loading={mark.isPending && mark.variables?.id === s.id}>
                      {s.doneAt ? <RotateCcw className="h-4 w-4" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
                      {s.doneAt ? "Open again" : "Mark as done"}
                    </Button>
                  )}
                  {canWrite && s.author.id === user.id && (
                    <Button size="sm" variant="ghost" onClick={() => setRemoving(s)}>
                      <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete
                    </Button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={() => remove.mutate(removing.id)}
        loading={remove.isPending}
        title="Delete this suggestion?"
        text="The group and supervisor won't see it any more."
        confirmLabel="Delete"
        danger
      />
    </div>
  );
}
