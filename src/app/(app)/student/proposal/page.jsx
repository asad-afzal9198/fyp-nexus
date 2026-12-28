"use client";

// Proposal: write a draft, submit it, and see the earlier versions

import clsx from "clsx";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileText, Plus, Trash2, ScanSearch, Send, Check, Circle, MessageSquareQuote } from "lucide-react";
import { api, get, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAction } from "@/lib/useAction";
import { useMyGroup } from "@/lib/useMyGroup";
import { fmtDate } from "@/lib/format";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import { Input, Textarea, ChipsInput } from "@/components/ui/Field";
import { ConfirmDialog } from "@/components/ui/Modal";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";
import FileDrop from "@/components/ui/FileDrop";
import OriginalityReport from "@/components/proposal/OriginalityReport";
import ProposalFile from "@/components/proposal/ProposalFile";

// Colour and label for each proposal status
const STATUS = {
  DRAFT: { tone: "neutral", label: "Draft" },
  SUBMITTED: { tone: "marigold", label: "Under review" },
  REVISION_REQUIRED: { tone: "warn", label: "Needs revision" },
  APPROVED: { tone: "ok", label: "Approved" },
  REJECTED: { tone: "risk", label: "Rejected" },
};
// Empty form for the first proposal
const EMPTY = { title: "", abstract: "", objectives: "", features: [""], techStack: [] };

// Chooses between the editor (draft) and the read-only view (submitted)
export default function ProposalPage() {
  const { user } = useAuth();
  const myGroup = useMyGroup();
  const group = myGroup.data?.group;
  const q = useQuery({ queryKey: ["student", "proposals"], queryFn: () => get("/student/proposals"), enabled: !!group?.supervisorId });
  const [selectedId, setSelectedId] = useState(null);

  if (myGroup.isLoading || q.isLoading) return <DashboardSkeleton />;
  if (myGroup.isError) return <ErrorState error={myGroup.error} onRetry={myGroup.refetch} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;

  if (!group?.supervisorId) {
    return (
      <>
        <PageHeader title="Proposal" />
        <Panel>
          <EmptyState icon={FileText} title="Proposals open once you have a supervisor" text="Your supervisor guides and endorses the proposal before the FYP coordinator approves it." action={<Button href={group ? "/student/supervisors" : "/student/group"}>{group ? "Find a supervisor" : "Form a group"}</Button>} />
        </Panel>
      </>
    );
  }

  const proposals = q.data.proposals;
  const latest = proposals[0];
  const selected = proposals.find((p) => p.id === selectedId) || latest;
  const isLeader = group.members.find((m) => m.user.id === user.id)?.isLeader;
  // A new version is possible only at the start or after a revision or rejection
  const canStartNew = !latest || ["REVISION_REQUIRED", "REJECTED"].includes(latest.status);

  return (
    <>
      <PageHeader
        title="Proposal"
        subtitle={latest ? `Version ${latest.version}, ${STATUS[latest.status].label.toLowerCase()}` : "Write your project proposal with your team"}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
        <div className="min-w-0 space-y-5">
          {!latest ? (
            <Editor key="new" initial={EMPTY} isLeader={isLeader} groupId={group.id} />
          ) : selected.status === "DRAFT" ? (
            <Editor key={selected.id} proposal={selected} initial={toForm(selected)} isLeader={isLeader} groupId={group.id} />
          ) : (
            <ReadOnly proposal={selected} groupId={group.id} isLatest={selected.id === latest.id} canStartNew={canStartNew} />
          )}
        </div>

        {proposals.length > 0 && (
          <Panel title="Versions" className="self-start" bodyClassName="p-2">
            <ul>
              {proposals.map((p) => (
                <li key={p.id}>
                  <button
                    onClick={() => setSelectedId(p.id)}
                    className={clsx("flex w-full items-center gap-3 rounded-tile px-3 py-2.5 text-left transition-colors", p.id === selected.id ? "bg-forest-mist" : "hover:bg-paper")}
                  >
                    <span className="num grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line-strong bg-surface text-[13px] font-semibold">v{p.version}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium">{p.title}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-ink-3">
                        {p.submittedAt ? fmtDate(p.submittedAt) : "Not submitted"}
                        <Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge>
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </>
  );
}

// Turns a saved proposal into form values
const toForm = (p) => ({
  title: p.title,
  abstract: p.abstract,
  objectives: p.objectives || "",
  features: p.features.length ? p.features : [""],
  techStack: p.techStack,
});
// Cleans the form values before sending them
const toBody = (f) => ({
  title: f.title.trim(),
  abstract: f.abstract.trim(),
  objectives: f.objectives.trim() || undefined,
  features: f.features.map((x) => x.trim()).filter(Boolean),
  techStack: f.techStack,
});

// ---------------- Draft editor ----------------

// Form for writing a draft
function Editor({ proposal, initial, isLeader, groupId }) {
  const [form, setForm] = useState(initial);
  const [file, setFile] = useState(null); // a document chosen but not uploaded yet
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  // Makes a change handler for one field of the form
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v?.target ? v.target.value : v }));
  const keys = [["student"]];

  // Saves the text first, then uploads the document. If only the upload fails, the text is still saved.
  async function saveDraft(body) {
    const res = await (proposal ? api.patch(`/student/proposals/${proposal.id}`, body) : api.post("/student/proposals", body));
    if (file) {
      const fd = new FormData();
      fd.append("file", file);
      await api.post(`/student/proposals/${res.data.proposal.id}/file`, fd).then(
        () => setFile(null),
        (err) => toast.error(`The draft is saved, but the document wasn't uploaded. ${errorMessage(err)}`)
      );
    }
    return res;
  }
  const save = useAction(saveDraft, { success: proposal ? "Draft saved" : "Draft created", invalidate: keys });
  const removeFile = useAction(() => api.delete(`/student/proposals/${proposal.id}/file`), { invalidate: keys });
  // Sends the draft to the supervisor
  const submit = useAction(() => api.post(`/student/proposals/${proposal.id}/submit`), {
    success: "Proposal submitted to your supervisor",
    invalidate: keys,
    onSuccess: () => setConfirmSubmit(false),
  });

  const body = toBody(form);
  // List of what is still missing; an empty list means the form is ready
  const problems = [
    body.title.length < 1 && "a title",
    body.abstract.length < 50 && "an abstract of at least 50 characters",
    body.features.length < 1 && "at least one feature",
  ].filter(Boolean);
  // True when something was changed but not saved yet
  const dirty = !!file || JSON.stringify(form) !== JSON.stringify(initial);

  return (
    <>
      <Panel
        title={proposal ? `Draft, version ${proposal.version}` : "New proposal"}
        action={proposal && <Badge>Draft</Badge>}
      >
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!problems.length) save.mutate(body);
          }}
        >
          <Input label="Project title" name="title" value={form.title} onChange={set("title")} maxLength={200} placeholder="e.g. Smart Irrigation System using IoT" />
          <Textarea
            label="Abstract"
            name="abstract"
            value={form.abstract}
            onChange={set("abstract")}
            maxLength={5000}
            className="min-h-[150px]"
            placeholder="The problem, who it affects, your solution and what makes it different"
            hint="At least 50 characters. This is what the originality check compares with past projects."
          />
          <Textarea label="Objectives (optional)" name="objectives" value={form.objectives} onChange={set("objectives")} maxLength={3000} className="min-h-[90px]" />

          <fieldset>
            <legend className="mb-1.5 text-[13px] font-medium text-ink-2">Main features</legend>
            <ul className="space-y-2">
              {form.features.map((f, i) => (
                <motion.li key={i} className="flex items-center gap-2" initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }}>
                  <span className="num w-6 text-right text-[13px] text-ink-3">{i + 1}</span>
                  <input
                    value={f}
                    onChange={(e) => setForm((s) => ({ ...s, features: s.features.map((x, j) => (j === i ? e.target.value : x)) }))}
                    placeholder="e.g. Automatic pump control"
                    aria-label={`Feature ${i + 1}`}
                    className="h-10 flex-1 rounded-tile border border-line-strong bg-surface px-3 text-[15px] focus:border-forest focus:outline-none focus:ring-4 focus:ring-forest/10"
                  />
                  <button
                    type="button"
                    onClick={() => setForm((s) => ({ ...s, features: s.features.length > 1 ? s.features.filter((_, j) => j !== i) : [""] }))}
                    className="grid h-9 w-9 place-items-center rounded-md text-ink-3 hover:bg-risk-tint hover:text-risk"
                    aria-label={`Remove feature ${i + 1}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </motion.li>
              ))}
            </ul>
            {form.features.length < 30 && (
              <Button type="button" variant="ghost" size="sm" className="ml-6 mt-2" onClick={() => setForm((s) => ({ ...s, features: [...s.features, ""] }))}>
                <Plus className="h-4 w-4" aria-hidden="true" /> Add feature
              </Button>
            )}
          </fieldset>

          <ChipsInput label="Technologies" id="tech" values={form.techStack} onChange={set("techStack")} placeholder="Type a technology and press Enter" hint="e.g. React, Node.js, PostgreSQL, ESP32" />

          <div>
            <p className="mb-1.5 text-[13px] font-medium text-ink-2">Proposal document (optional)</p>
            {proposal?.fileName && !file ? (
              <ProposalFile proposal={proposal} groupId={groupId} onRemove={() => removeFile.mutate()} removing={removeFile.isPending} />
            ) : (
              <FileDrop file={file} onFile={setFile} accept=".pdf,.doc,.docx" hint="PDF or Word, up to 20 MB" />
            )}
            <p className="mt-1.5 text-[13px] text-ink-3">{file ? "The document is uploaded when you save the draft." : "Your supervisor and the FYP coordinator can download it."}</p>
          </div>

          {problems.length > 0 && <p className="text-[13px] text-ink-3">To save, add {problems.join(", ")}.</p>}

          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-5">
            <Button type="submit" variant="outline" loading={save.isPending} disabled={problems.length > 0 || (proposal && !dirty)}>
              {proposal ? "Save draft" : "Create draft"}
            </Button>
            {proposal && (
              <Button type="button" onClick={() => setConfirmSubmit(true)} disabled={!isLeader || dirty}>
                <Send className="h-4 w-4" aria-hidden="true" /> Submit to supervisor
              </Button>
            )}
            {proposal && !isLeader && <span className="text-[13px] text-ink-3">Your group leader submits the proposal.</span>}
            {proposal && isLeader && dirty && <span className="text-[13px] text-ink-3">Save your changes before submitting.</span>}
          </div>
        </form>
      </Panel>

      {proposal && <OriginalityPanel proposal={proposal} />}

      <ConfirmDialog
        open={confirmSubmit}
        onClose={() => setConfirmSubmit(false)}
        onConfirm={() => submit.mutate()}
        loading={submit.isPending}
        title="Submit this proposal?"
        text="It goes to your supervisor for endorsement, then to the FYP coordinator. You can't edit it after submitting."
        confirmLabel="Submit proposal"
      />
    </>
  );
}

// ---------------- Originality check ----------------

// Result of the originality check, with a button to run it again
function OriginalityPanel({ proposal }) {
  const [report, setReport] = useState(proposal.originalityReports?.[0] || null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setReport(proposal.originalityReports?.[0] || null), [proposal]);

  async function run() {
    setBusy(true);
    try {
      const { data } = await api.post(`/student/proposals/${proposal.id}/originality-check`);
      setReport(data.report);
      toast.success("Originality check complete");
    } catch (err) {
      toast.error(err.response?.status === 503 ? "The originality checker isn't switched on yet. It arrives with the AI features." : errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel
      title="Originality check"
      action={
        <Button variant="outline" size="sm" onClick={run} loading={busy}>
          <ScanSearch className="h-4 w-4" aria-hidden="true" /> {report ? "Check again" : "Check originality"}
        </Button>
      }
    >
      {report ? (
        <OriginalityReport report={report} />
      ) : (
        <p className="text-sm text-ink-2">Compare your saved draft with past projects and this batch&apos;s proposals. You&apos;ll see what has already been done and ideas to make yours stand out. The check also runs automatically when you submit, and your supervisor sees the result.</p>
      )}
    </Panel>
  );
}

// ---------------- Submitted / decided ----------------

// A submitted proposal with its approval steps and comments
function ReadOnly({ proposal, groupId, isLatest, canStartNew }) {
  const startNew = useAction(() => api.post("/student/proposals", toBody(toForm(proposal))), { success: "New draft created from this version", invalidate: [["student"]] });
  const decided = ["APPROVED", "REJECTED"].includes(proposal.status) || (proposal.status === "REVISION_REQUIRED" && !!proposal.adminComment);

  const steps = [
    { label: "Submitted", done: !!proposal.submittedAt, date: proposal.submittedAt },
    { label: "Endorsed by supervisor", done: proposal.supervisorApproved, failed: proposal.status === "REVISION_REQUIRED" && !proposal.supervisorApproved },
    {
      label: proposal.status === "APPROVED" ? "Approved by coordinator" : proposal.status === "REJECTED" ? "Rejected by coordinator" : "Coordinator decision",
      done: proposal.status === "APPROVED",
      failed: proposal.status === "REJECTED" || (proposal.status === "REVISION_REQUIRED" && proposal.supervisorApproved),
    },
  ];

  return (
    <>
      <Panel>
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[13px] text-ink-2">Version {proposal.version}</p>
            <h2 className="mt-0.5 text-[22px] font-semibold leading-snug">{proposal.title}</h2>
          </div>
          <Badge tone={STATUS[proposal.status].tone} dot>
            {STATUS[proposal.status].label}
          </Badge>
        </div>

        {/* Approval route */}
        <ol className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.label} className={clsx("flex items-center gap-2.5 rounded-tile border px-3 py-2.5 text-[13.5px]", s.done ? "border-ok/30 bg-ok-tint/50" : s.failed ? "border-risk/30 bg-risk-tint/50" : "border-line")}>
              <span className={clsx("grid h-6 w-6 shrink-0 place-items-center rounded-full", s.done ? "bg-ok text-white" : s.failed ? "bg-risk text-white" : "border border-line-strong text-ink-3")}>
                {s.done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : s.failed ? "!" : <Circle className="h-2 w-2" aria-hidden="true" />}
              </span>
              <span>
                {s.label}
                {s.date && <span className="block text-[12px] text-ink-3">{fmtDate(s.date)}</span>}
              </span>
            </li>
          ))}
        </ol>

        {(proposal.supervisorComment || proposal.adminComment) && (
          <div className="mb-6 space-y-3">
            {proposal.supervisorComment && <Comment who="Supervisor" text={proposal.supervisorComment} />}
            {proposal.adminComment && <Comment who="FYP coordinator" text={proposal.adminComment} />}
          </div>
        )}

        <Section title="Abstract">{proposal.abstract}</Section>
        {proposal.objectives && <Section title="Objectives">{proposal.objectives}</Section>}
        <Section title="Main features">
          <ul className="list-disc space-y-1 pl-5">
            {proposal.features.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </Section>
        {proposal.techStack.length > 0 && (
          <Section title="Technologies">
            <div className="flex flex-wrap gap-1.5">
              {proposal.techStack.map((t) => (
                <Badge key={t} tone="forest">
                  {t}
                </Badge>
              ))}
            </div>
          </Section>
        )}

        {proposal.fileName && (
          <Section title="Proposal document">
            <ProposalFile proposal={proposal} groupId={groupId} />
          </Section>
        )}

        {isLatest && canStartNew && (
          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-5">
            <Button onClick={() => startNew.mutate()} loading={startNew.isPending}>
              Start version {proposal.version + 1}
            </Button>
            <span className="text-[13px] text-ink-3">Copies this version into a new draft so you can address the feedback.</span>
          </div>
        )}
        {decided && proposal.status === "APPROVED" && <p className="mt-5 text-[13.5px] text-ok">Approved. Your group is now in development; track work in the workspace.</p>}
      </Panel>
      {proposal.originalityReports?.[0] && (
        <Panel title="Originality check">
          <OriginalityReport report={proposal.originalityReports[0]} />
        </Panel>
      )}
    </>
  );
}

// One titled part of the proposal
function Section({ title, children }) {
  return (
    <section className="mb-5 last:mb-0">
      <h3 className="mb-1.5 text-[14px] font-semibold text-ink-2">{title}</h3>
      <div className="max-w-[72ch] whitespace-pre-line text-[15px] leading-relaxed">{children}</div>
    </section>
  );
}

// Comment of the supervisor or the coordinator
function Comment({ who, text }) {
  return (
    <div className="flex gap-3 rounded-tile bg-paper p-4">
      <MessageSquareQuote className="h-5 w-5 shrink-0 text-ink-3" aria-hidden="true" />
      <div>
        <p className="text-[13px] font-medium text-ink-2">{who}</p>
        <p className="mt-0.5 text-[14.5px]">{text}</p>
      </div>
    </div>
  );
}
