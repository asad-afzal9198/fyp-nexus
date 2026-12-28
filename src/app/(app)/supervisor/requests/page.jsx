"use client";

// Supervision requests: the supervisor accepts or declines a group

import clsx from "clsx";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { Inbox, Check, X, Clock } from "lucide-react";
import { formatDistanceToNowStrict } from "date-fns";
import { api, get } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import { fmtAgo, fmtDate } from "@/lib/format";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Bar from "@/components/ui/Bar";
import Modal from "@/components/ui/Modal";
import { Textarea } from "@/components/ui/Field";
import { Avatar } from "@/components/ui/Avatar";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

const TABS = [
  ["PENDING", "Waiting"],
  ["ACCEPTED", "Accepted"],
  ["REJECTED", "Declined"],
  ["EXPIRED", "Expired"],
];
// Reasons for declining, as the supervisor sees them
const REASONS = [
  ["CAPACITY_FULL", "My groups are full"],
  ["NOT_MY_AREA", "Outside my research area"],
  ["IDEA_NEEDS_REFINEMENT", "The idea needs refinement"],
  ["OTHER", "Other reason"],
];

export default function SupervisorRequests() {
  const [status, setStatus] = useState("PENDING");
  const [rejecting, setRejecting] = useState(null);
  const q = useQuery({ queryKey: ["supervisor", "requests", status], queryFn: () => get("/supervisor/requests", { status }) });
  // Accepts the group; the API closes its other requests
  const accept = useAction((id) => api.post(`/supervisor/requests/${id}/accept`), { invalidate: [["supervisor"]] });

  if (q.isLoading) return <DashboardSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const { requests, capacity } = q.data;
  const full = capacity.available === 0;

  return (
    <>
      <PageHeader
        title="Supervision requests"
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-3">
            {capacity.available} of {capacity.max} slots open
            <span className="inline-block w-28">
              <Bar value={capacity.current} max={capacity.max} tone={full ? "warn" : "forest"} height={6} />
            </span>
          </span>
        }
      />

      <div className="mb-5 segmented" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={status === k} onClick={() => setStatus(k)} className={clsx("rounded-[8px] px-3 py-1.5", status === k ? "bg-forest text-white" : "text-ink-2 hover:text-ink")}>
            {label}
          </button>
        ))}
      </div>

      {full && status === "PENDING" && requests.length > 0 && <p className="mb-4 rounded-panel border border-warn/30 bg-warn-tint/60 px-4 py-3 text-sm">You're at full capacity, so you can't accept more groups. Decline with "My groups are full" so they can look elsewhere.</p>}

      {requests.length === 0 ? (
        <Panel>
          <EmptyState icon={Inbox} title={status === "PENDING" ? "No requests waiting" : "Nothing here"} text={status === "PENDING" ? "When a group requests you as supervisor, it appears here and you get a notification." : undefined} />
        </Panel>
      ) : (
        <ul className="space-y-4">
          <AnimatePresence initial={false}>
            {requests.map((r, i) => (
              <motion.li key={r.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40 }} transition={{ delay: i * 0.04 }} className="panel p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[13px] text-ink-2">{r.group.session?.name}</p>
                    <h2 className="text-[18px] font-semibold">{r.group.name}</h2>
                  </div>
                  {r.status === "PENDING" ? (
                    <span className="inline-flex items-center gap-1 text-[13px] text-marigold-deep">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" /> Expires in {formatDistanceToNowStrict(new Date(r.expiresAt))}
                    </span>
                  ) : (
                    <span className="text-[13px] text-ink-3">{fmtDate(r.respondedAt || r.createdAt)}</span>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                  <div>
                    <h3 className="mb-1 text-[13px] font-medium text-ink-2">Project idea</h3>
                    <p className="whitespace-pre-line text-[14.5px] leading-relaxed">{r.projectIdea}</p>
                    {r.message && (
                      <p className="mt-3 rounded-tile bg-paper px-3.5 py-2.5 text-[14px] text-ink-2">
                        <span className="font-medium text-ink">Their message: </span>
                        {r.message}
                      </p>
                    )}
                  </div>
                  <div>
                    <h3 className="mb-2 text-[13px] font-medium text-ink-2">Team</h3>
                    <ul className="space-y-2.5">
                      {r.group.members.map((m) => (
                        <li key={m.user.id} className="flex items-center gap-2.5">
                          <Avatar name={m.user.name} size={32} />
                          <div className="min-w-0">
                            <p className="truncate text-[14px] font-medium">{m.user.name}</p>
                            <p className="truncate text-[12.5px] text-ink-3">
                              {m.user.studentProfile?.rollNumber}
                              {m.user.studentProfile?.cgpa != null && `, CGPA ${m.user.studentProfile.cgpa}`}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {r.status === "PENDING" && (
                  <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
                    <Button onClick={() => accept.mutate(r.id)} loading={accept.isPending && accept.variables === r.id} disabled={full}>
                      <Check className="h-4 w-4" aria-hidden="true" /> Accept group
                    </Button>
                    <Button variant="outline" onClick={() => setRejecting(r)}>
                      <X className="h-4 w-4" aria-hidden="true" /> Decline
                    </Button>
                    <span className="self-center text-[12.5px] text-ink-3">Sent {fmtAgo(r.createdAt)}</span>
                  </div>
                )}
                {r.status === "REJECTED" && r.rejectionReason && <Badge className="mt-4" tone="risk">{REASONS.find(([k]) => k === r.rejectionReason)?.[1]}</Badge>}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      <RejectModal request={rejecting} onClose={() => setRejecting(null)} />
    </>
  );
}

// Popup for declining a request with a reason
function RejectModal({ request, onClose }) {
  const [reason, setReason] = useState("NOT_MY_AREA");
  const [note, setNote] = useState("");
  const reject = useAction(() => api.post(`/supervisor/requests/${request.id}/reject`, { reason, note: note.trim() || undefined }), {
    success: "Request declined. The group has been told why.",
    invalidate: [["supervisor"]],
    onSuccess: () => {
      setNote("");
      onClose();
    },
  });
  return (
    <Modal
      open={!!request}
      onClose={onClose}
      title={`Decline ${request?.group.name}?`}
      description="The group sees your reason, which helps them choose their next request."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => reject.mutate()} loading={reject.isPending}>
            Decline request
          </Button>
        </>
      }
    >
      <fieldset className="mb-4 space-y-2">
        <legend className="mb-2 text-[13px] font-medium text-ink-2">Reason</legend>
        {REASONS.map(([k, label]) => (
          <label key={k} className={clsx("flex cursor-pointer items-center gap-3 rounded-tile border px-3.5 py-2.5 text-[14.5px] transition-colors", reason === k ? "border-forest bg-forest-mist/50" : "border-line hover:border-line-strong")}>
            <input type="radio" name="reason" value={k} checked={reason === k} onChange={() => setReason(k)} className="accent-[#12392D]" />
            {label}
          </label>
        ))}
      </fieldset>
      <Textarea label="Note to the group (optional)" name="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} className="min-h-[80px]" placeholder="e.g. Try Dr. Ayesha Malik, who works on NLP." />
    </Modal>
  );
}
