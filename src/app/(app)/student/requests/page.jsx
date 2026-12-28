"use client";

// Supervision requests of the group, with their status

import clsx from "clsx";
import { useState } from "react";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { Send, Clock } from "lucide-react";
import { api, get } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAction } from "@/lib/useAction";
import { useMyGroup } from "@/lib/useMyGroup";
import { fmtDate, fmtAgo } from "@/lib/format";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import { Avatar } from "@/components/ui/Avatar";
import { ConfirmDialog } from "@/components/ui/Modal";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { formatDistanceToNowStrict } from "date-fns";

// Colour and label for each request status
const STATUS = {
  PENDING: { tone: "marigold", label: "Waiting for reply", edge: "bg-marigold" },
  ACCEPTED: { tone: "ok", label: "Accepted", edge: "bg-ok" },
  REJECTED: { tone: "risk", label: "Declined", edge: "bg-risk" },
  EXPIRED: { tone: "neutral", label: "Expired", edge: "bg-line-strong" },
  CANCELLED: { tone: "neutral", label: "Cancelled", edge: "bg-line-strong" },
};
// Reasons a supervisor can give for declining
const REASON = {
  CAPACITY_FULL: "Supervisor's groups are full",
  NOT_MY_AREA: "Outside the supervisor's research area",
  IDEA_NEEDS_REFINEMENT: "The idea needs more refinement",
  OTHER: "Other reason",
};

export default function RequestsPage() {
  const { user } = useAuth();
  const myGroup = useMyGroup();
  const group = myGroup.data?.group;
  const isLeader = group?.members.find((m) => m.user.id === user.id)?.isLeader;
  const q = useQuery({ queryKey: ["student", "requests"], queryFn: () => get("/student/requests"), enabled: !!group });
  const [cancelId, setCancelId] = useState(null);
  // Cancels a request that is still waiting
  const cancel = useAction((id) => api.post(`/student/requests/${id}/cancel`), { success: "Request cancelled", invalidate: [["student"]], onSuccess: () => setCancelId(null) });

  if (myGroup.isLoading || (group && q.isLoading)) return <DashboardSkeleton />;
  if (myGroup.isError) return <ErrorState error={myGroup.error} onRetry={myGroup.refetch} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;

  const requests = q.data?.requests || [];

  return (
    <>
      <PageHeader title="Supervision requests" subtitle="Every request your group has sent, and what came of it." actions={!group?.supervisorId && isLeader && <Button href="/student/supervisors">Send a new request</Button>} />

      {!group ? (
        <Panel>
          <EmptyState icon={Send} title="No group yet" text="Requests are sent by a group. Create or join a group first." action={<Button href="/student/group">Go to my group</Button>} />
        </Panel>
      ) : requests.length === 0 ? (
        <Panel>
          <EmptyState icon={Send} title="No requests sent yet" text="Browse supervisors and send a request with your project idea." action={isLeader && <Button href="/student/supervisors">Find a supervisor</Button>} />
        </Panel>
      ) : (
        <ul className="space-y-3">
          {requests.map((r, i) => {
            const st = STATUS[r.status];
            return (
              <motion.li key={r.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="relative overflow-hidden panel p-5 pl-6">
                <span className={clsx("absolute inset-y-0 left-0 w-1", st.edge)} aria-hidden="true" />
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={r.supervisor.name} src={r.supervisor.avatarUrl} size={42} />
                    <div>
                      <p className="font-semibold">{r.supervisor.name}</p>
                      <p className="text-[13px] text-ink-2">{r.supervisor.supervisorProfile?.designation}</p>
                    </div>
                  </div>
                  <Badge tone={st.tone} dot>
                    {st.label}
                  </Badge>
                </div>

                <p className="mt-3 line-clamp-3 text-[14.5px] text-ink-2">{r.projectIdea}</p>

                {r.status === "REJECTED" && r.rejectionReason && (
                  <div className="mt-3 rounded-tile bg-risk-tint/60 px-3.5 py-2.5 text-[14px]">
                    <span className="font-medium text-risk">{REASON[r.rejectionReason]}</span>
                    {r.rejectionNote && <span className="text-ink-2">: {r.rejectionNote}</span>}
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[13px] text-ink-3">
                  <span>
                    Sent {fmtAgo(r.createdAt)}
                    {r.respondedAt && r.status !== "PENDING" && `, answered ${fmtDate(r.respondedAt)}`}
                  </span>
                  {r.status === "PENDING" && (
                    <span className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1 text-marigold-deep">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" /> Expires in {formatDistanceToNowStrict(new Date(r.expiresAt))}
                      </span>
                      {isLeader && (
                        <Button variant="ghost" size="sm" onClick={() => setCancelId(r.id)}>
                          Cancel request
                        </Button>
                      )}
                    </span>
                  )}
                </div>
              </motion.li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={!!cancelId}
        onClose={() => setCancelId(null)}
        onConfirm={() => cancel.mutate(cancelId)}
        loading={cancel.isPending}
        title="Cancel this request?"
        text="The supervisor won't be able to accept it anymore. You can send a new request later."
        confirmLabel="Cancel request"
        danger
      />
    </>
  );
}
