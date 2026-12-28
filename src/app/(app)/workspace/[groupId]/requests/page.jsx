"use client";

// Formal requests of a group: more time, a member change or another supervisor

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { GitPullRequestArrow } from "lucide-react";
import { api, get } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAction } from "@/lib/useAction";
import { todayInput } from "@/lib/format";
import { useWorkspace } from "@/components/workspace/WorkspaceContext";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import { Input, Textarea, SelectField } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";
import RequestList, { TYPE } from "@/components/requests/RequestList";

export default function WorkspaceRequests() {
  const { user } = useAuth();
  const { groupId, group, milestones, myAccess } = useWorkspace();
  const q = useQuery({ queryKey: ["requests", "group", groupId], queryFn: () => get(`/groups/${groupId}/requests`) });
  const cancel = useAction((id) => api.post(`/groups/${groupId}/requests/${id}/cancel`), { success: "Request cancelled", invalidate: [["requests"]] });

  if (q.isLoading) return <Skeleton className="h-72" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;

  return (
    <div className={myAccess === "member" ? "grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_380px]" : ""}>
      <div className="min-w-0">
        {q.data.requests.length === 0 ? (
          <Panel>
            <EmptyState icon={GitPullRequestArrow} title="No requests" text="Need more time, a member is leaving, or the group needs a different supervisor? Make a formal request so the decision is on record." />
          </Panel>
        ) : (
          <RequestList requests={q.data.requests} decideBase={myAccess === "supervisor" ? "/supervisor" : myAccess === "admin" ? "/admin" : null} onCancel={(id) => cancel.mutate(id)} currentUserId={user.id} invalidate={[["group", groupId]]} />
        )}
      </div>
      {myAccess === "member" && <NewRequest groupId={groupId} group={group} milestones={milestones} userId={user.id} />}
    </div>
  );
}

// Form for a new request; its fields depend on the type
function NewRequest({ groupId, group, milestones, userId }) {
  const tasks = useQuery({ queryKey: ["group", groupId, "tasks"], queryFn: () => get(`/groups/${groupId}/tasks`) });
  const blank = { type: "DEADLINE_EXTENSION", target: "", requestedDate: "", targetUserId: userId, reason: "" };
  const [f, setF] = useState(blank);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  const send = useAction(
    () => {
      const body = { type: f.type, reason: f.reason.trim() };
      if (f.type === "DEADLINE_EXTENSION") {
        // The target looks like "m:12" (milestone) or "t:12" (task)
        const [kind, id] = f.target.split(":");
        body[kind === "m" ? "milestoneId" : "taskId"] = id;
        body.requestedDate = f.requestedDate;
      }
      if (f.type === "MEMBER_CHANGE") body.targetUserId = f.targetUserId;
      return api.post(`/groups/${groupId}/requests`, body);
    },
    { success: "Request sent", invalidate: [["requests"]], onSuccess: () => setF(blank) }
  );

  // Only unfinished tasks with a date can get more time
  const openTasks = (tasks.data?.tasks || []).filter((t) => ["TODO", "IN_PROGRESS"].includes(t.status) && t.dueDate);
  // The send button works only when the needed fields are filled
  const ok =
    f.reason.trim().length >= 10 &&
    (f.type !== "DEADLINE_EXTENSION" || (f.target && f.requestedDate)) &&
    (f.type !== "MEMBER_CHANGE" || f.targetUserId);

  return (
    <Panel title="New request" className="self-start lg:sticky lg:top-36">
      <div className="space-y-4">
        <SelectField label="What do you need?" name="rtype" value={f.type} onChange={set("type")}>
          {Object.entries(TYPE).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </SelectField>

        {f.type === "DEADLINE_EXTENSION" && (
          <>
            <SelectField label="For" name="rtarget" value={f.target} onChange={set("target")} hint="Task extensions go to your supervisor; milestone extensions to the FYP coordinator.">
              <option value="">Choose a milestone or task</option>
              <optgroup label="Milestones">
                {milestones.map((m) => (
                  <option key={m.id} value={`m:${m.id}`}>
                    {m.title}
                  </option>
                ))}
              </optgroup>
              {openTasks.length > 0 && (
                <optgroup label="Tasks">
                  {openTasks.map((t) => (
                    <option key={t.id} value={`t:${t.id}`}>
                      {t.title}
                    </option>
                  ))}
                </optgroup>
              )}
            </SelectField>
            <Input label="New date you're asking for" name="rdate" type="date" min={todayInput()} value={f.requestedDate} onChange={set("requestedDate")} />
          </>
        )}

        {f.type === "MEMBER_CHANGE" && (
          <SelectField label="Who is leaving?" name="rwho" value={f.targetUserId} onChange={set("targetUserId")} hint="Goes to the FYP coordinator for approval.">
            {group.members.map((m) => (
              <option key={m.user.id} value={m.user.id}>
                {m.user.name}
                {m.user.id === userId ? " (me)" : ""}
              </option>
            ))}
          </SelectField>
        )}
        {f.type === "SUPERVISOR_CHANGE" && <p className="text-[13px] text-ink-2">Goes to the FYP coordinator, who chooses the new supervisor if they approve.</p>}

        <Textarea label="Reason" name="reason" value={f.reason} onChange={set("reason")} maxLength={2000} className="min-h-[100px]" hint="At least 10 characters. Be specific." />
        <Button className="w-full" onClick={() => send.mutate()} loading={send.isPending} disabled={!ok}>
          Send request
        </Button>
      </div>
    </Panel>
  );
}
