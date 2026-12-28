"use client";

// The proposal inside the workspace; the supervisor reviews it here

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileText, Check, RotateCcw } from "lucide-react";
import { api, get } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import { fmtDate } from "@/lib/format";
import { useWorkspace } from "@/components/workspace/WorkspaceContext";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import { Textarea } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/States";
import OriginalityReport from "@/components/proposal/OriginalityReport";
import ProposalFile from "@/components/proposal/ProposalFile";

const STATUS = { DRAFT: ["neutral", "Draft"], SUBMITTED: ["marigold", "Under review"], REVISION_REQUIRED: ["warn", "Needs revision"], APPROVED: ["ok", "Approved"], REJECTED: ["risk", "Rejected"] };

// Latest proposal inside the workspace. The supervisor endorses or sends it back here.
export default function WorkspaceProposal() {
  const { groupId, latestProposal: p, myAccess, refetch } = useWorkspace();
  const [comment, setComment] = useState("");
  // Endorses the proposal or asks for a revision
  const review = useAction((decision) => api.post(`/supervisor/groups/${groupId}/proposals/${p.id}/review`, { decision, ...(comment.trim() && { comment: comment.trim() }) }), {
    invalidate: [["group", groupId], ["supervisor"]],
    onSuccess: () => {
      setComment("");
      refetch();
    },
  });

  if (!p) {
    return (
      <Panel>
        <EmptyState icon={FileText} title="No proposal yet" text="The group writes its proposal on the Proposal page, then submits it here for review." action={myAccess === "member" && <Button href="/student/proposal">Write the proposal</Button>} />
      </Panel>
    );
  }
  const [tone, label] = STATUS[p.status];
  const awaiting = myAccess === "supervisor" && p.status === "SUBMITTED" && !p.supervisorApproved;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Panel>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[13px] text-ink-2">
              Version {p.version}
              {p.submittedAt && `, submitted ${fmtDate(p.submittedAt)}`}
            </p>
            <h2 className="mt-0.5 text-[21px] font-semibold leading-snug">{p.title}</h2>
          </div>
          <div className="flex gap-2">
            <Badge tone={tone} dot>
              {label}
            </Badge>
            {p.supervisorApproved && p.status === "SUBMITTED" && <Badge tone="ok">Endorsed, with coordinator</Badge>}
          </div>
        </div>
        <h3 className="mb-1 text-[14px] font-semibold text-ink-2">Abstract</h3>
        <p className="mb-5 max-w-[72ch] whitespace-pre-line leading-relaxed">{p.abstract}</p>
        {p.objectives && (
          <>
            <h3 className="mb-1 text-[14px] font-semibold text-ink-2">Objectives</h3>
            <p className="mb-5 max-w-[72ch] whitespace-pre-line leading-relaxed">{p.objectives}</p>
          </>
        )}
        <h3 className="mb-1 text-[14px] font-semibold text-ink-2">Main features</h3>
        <ul className="mb-5 list-disc space-y-1 pl-5">
          {p.features.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-1.5">
          {p.techStack.map((t) => (
            <Badge key={t} tone="forest">
              {t}
            </Badge>
          ))}
        </div>
        {p.fileName && (
          <div className="mt-5">
            <h3 className="mb-1.5 text-[14px] font-semibold text-ink-2">Proposal document</h3>
            <ProposalFile proposal={p} groupId={groupId} />
          </div>
        )}
      </Panel>

      <div className="space-y-5">
        {awaiting && (
          <Panel title="Your review">
            <Textarea label="Comment" name="comment" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={3000} className="min-h-[100px]" hint="Required when sending it back." />
            <div className="mt-3 flex flex-col gap-2">
              <Button onClick={() => review.mutate("APPROVE")} loading={review.isPending && review.variables === "APPROVE"}>
                <Check className="h-4 w-4" aria-hidden="true" /> Endorse and send to coordinator
              </Button>
              <Button variant="outline" onClick={() => review.mutate("REQUEST_REVISION")} loading={review.isPending && review.variables === "REQUEST_REVISION"} disabled={!comment.trim()}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" /> Send back for revision
              </Button>
            </div>
          </Panel>
        )}
        <Panel title="Originality check">
          {p.originalityReports?.[0] ? (
            <OriginalityReport report={p.originalityReports[0]} />
          ) : (
            <p className="text-sm text-ink-2">{p.status === "DRAFT" ? "The group can check originality from their Proposal page." : "The check runs automatically when the proposal is submitted. It appears here once the AI service has processed it."}</p>
          )}
        </Panel>
        {(p.supervisorComment || p.adminComment) && (
          <Panel title="Comments">
            {p.supervisorComment && (
              <p className="mb-3 text-[14px]">
                <span className="font-medium">Supervisor: </span>
                {p.supervisorComment}
              </p>
            )}
            {p.adminComment && (
              <p className="text-[14px]">
                <span className="font-medium">Coordinator: </span>
                {p.adminComment}
              </p>
            )}
          </Panel>
        )}
      </div>
    </div>
  );
}
