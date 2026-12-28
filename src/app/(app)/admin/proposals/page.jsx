"use client";

// Proposals waiting for the coordinator's decision, and the earlier ones

import clsx from "clsx";
import { useState } from "react";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { FileText, Check, RotateCcw, X } from "lucide-react";
import { api, get } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import { fmtDate } from "@/lib/format";
import { useSessionPicker } from "@/components/admin/SessionPicker";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Modal from "@/components/ui/Modal";
import { Textarea } from "@/components/ui/Field";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";
import OriginalityReport from "@/components/proposal/OriginalityReport";
import ProposalFile from "@/components/proposal/ProposalFile";

const TABS = [
  ["SUBMITTED", "Awaiting decision"],
  ["APPROVED", "Approved"],
  ["REVISION_REQUIRED", "Sent back"],
  ["REJECTED", "Rejected"],
];
// Colour and label for each result of the originality check
const VERDICT = { ORIGINAL: ["ok", "Original"], SIMILAR: ["warn", "Similar"], LIKELY_DUPLICATE: ["risk", "Likely duplicate"] };

export default function AdminProposals() {
  const sp = useSessionPicker();
  const [status, setStatus] = useState("SUBMITTED");
  const [open, setOpen] = useState(null);
  const q = useQuery({ queryKey: ["admin", "proposals", sp.sessionId, status], queryFn: () => get("/admin/proposals", { sessionId: sp.sessionId, status }), enabled: !!sp.sessionId });

  if (sp.loading || q.isLoading) return <DashboardSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const list = q.data?.proposals || [];

  return (
    <>
      <PageHeader title="Proposals" subtitle="Approve proposals after the supervisor has endorsed them" actions={sp.picker} />
      <div className="mb-5 segmented" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={status === k} onClick={() => setStatus(k)} className={clsx("rounded-[8px] px-3 py-1.5", status === k ? "bg-forest text-white" : "text-ink-2 hover:text-ink")}>
            {label}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <Panel>
          <EmptyState icon={FileText} title="Nothing here" text={status === "SUBMITTED" ? "Proposals appear here once groups submit them." : undefined} />
        </Panel>
      ) : (
        <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {list.map((p, i) => {
            const rep = p.originalityReports[0];
            return (
              <motion.li key={p.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="flex flex-col panel p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-[13px] text-ink-2">
                    {p.group.name}, v{p.version}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {p.status === "SUBMITTED" && (p.supervisorApproved ? <Badge tone="ok">Endorsed</Badge> : <Badge tone="marigold">With supervisor</Badge>)}
                    {rep && <Badge tone={VERDICT[rep.verdict][0]}>{VERDICT[rep.verdict][1]}</Badge>}
                  </div>
                </div>
                <h2 className="mt-1 text-[17px] font-semibold leading-snug">{p.title}</h2>
                <p className="mt-1.5 line-clamp-3 text-[14px] text-ink-2">{p.abstract}</p>
                <p className="mt-3 text-[13px] text-ink-3">
                  Supervisor: {p.group.supervisor?.name || "None"}
                  {p.submittedAt && `, submitted ${fmtDate(p.submittedAt)}`}
                </p>
                <div className="mt-auto pt-4">
                  <Button size="sm" variant={p.status === "SUBMITTED" && p.supervisorApproved ? "primary" : "outline"} onClick={() => setOpen(p)}>
                    {p.status === "SUBMITTED" && p.supervisorApproved ? "Review and decide" : "View"}
                  </Button>
                </div>
              </motion.li>
            );
          })}
        </ul>
      )}
      <DecisionModal proposal={open} onClose={() => setOpen(null)} />
    </>
  );
}

// Popup where the coordinator approves, rejects or asks for a revision
function DecisionModal({ proposal: p, onClose }) {
  const [comment, setComment] = useState("");
  const decide = useAction((decision) => api.post(`/admin/proposals/${p.id}/decision`, { decision, ...(comment.trim() && { comment: comment.trim() }) }), {
    invalidate: [["admin"]],
    onSuccess: () => {
      setComment("");
      onClose();
    },
  });
  const canDecide = p?.status === "SUBMITTED" && p?.supervisorApproved;
  const rep = p?.originalityReports?.[0];

  return (
    <Modal
      open={!!p}
      onClose={onClose}
      width={760}
      title={p?.title}
      description={p && `${p.group.name}, version ${p.version}. Team: ${p.group.members.map((m) => m.user.name).join(", ")}`}
      footer={
        canDecide ? (
          <>
            <Button variant="ghost" onClick={() => decide.mutate("REJECT")} loading={decide.isPending && decide.variables === "REJECT"} disabled={!comment.trim()}>
              <X className="h-4 w-4" aria-hidden="true" /> Reject
            </Button>
            <Button variant="outline" onClick={() => decide.mutate("REQUEST_REVISION")} loading={decide.isPending && decide.variables === "REQUEST_REVISION"} disabled={!comment.trim()}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" /> Request revision
            </Button>
            <Button onClick={() => decide.mutate("APPROVE")} loading={decide.isPending && decide.variables === "APPROVE"}>
              <Check className="h-4 w-4" aria-hidden="true" /> Approve
            </Button>
          </>
        ) : null
      }
    >
      {p && (
        <div className="space-y-5">
          <section>
            <h3 className="mb-1 text-[14px] font-semibold text-ink-2">Abstract</h3>
            <p className="whitespace-pre-line leading-relaxed">{p.abstract}</p>
          </section>
          <section>
            <h3 className="mb-1 text-[14px] font-semibold text-ink-2">Features</h3>
            <ul className="list-disc space-y-0.5 pl-5">
              {p.features.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </section>
          {p.fileName && (
            <section>
              <h3 className="mb-1.5 text-[14px] font-semibold text-ink-2">Proposal document</h3>
              <ProposalFile proposal={p} groupId={p.group.id} />
            </section>
          )}
          {p.supervisorComment && (
            <p className="rounded-tile bg-paper px-3.5 py-2.5 text-[14px]">
              <span className="font-medium">Supervisor: </span>
              {p.supervisorComment}
            </p>
          )}
          {rep ? (
            <section className="rounded-tile border border-line p-4">
              <h3 className="mb-3 text-[14px] font-semibold">Originality check</h3>
              <OriginalityReport report={rep} />
            </section>
          ) : (
            <p className="text-[13px] text-ink-3">No originality check was run for this version.</p>
          )}
          {canDecide && <Textarea label="Comment to the group" name="decisionComment" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={3000} className="min-h-[80px]" hint="Required to reject or request a revision." />}
        </div>
      )}
    </Modal>
  );
}
