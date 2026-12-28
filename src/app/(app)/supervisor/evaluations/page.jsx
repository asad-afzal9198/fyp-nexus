"use client";

// Evaluations: the supervisor marks own groups (internal) and panel groups

import clsx from "clsx";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { ClipboardCheck, Check, CalendarDays, MapPin, Lock } from "lucide-react";
import { api, get } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import { fmtDate } from "@/lib/format";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Modal from "@/components/ui/Modal";
import { SelectField, Textarea } from "@/components/ui/Field";
import { AvatarStack } from "@/components/ui/Avatar";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

const TYPE_LABEL = { INTERNAL: "Internal", MID: "Mid evaluation", FINAL: "Final evaluation" };

export default function EvaluationsPage() {
  const q = useQuery({ queryKey: ["supervisor", "evaluations"], queryFn: () => get("/supervisor/evaluations") });
  const [marking, setMarking] = useState(null); // { group, type, locked }

  if (q.isLoading) return <DashboardSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const { internal, panels, rubrics, myEvaluations } = q.data;
  // The marks this supervisor already gave, if any
  const marked = (groupId, type, studentId = null) => myEvaluations.find((e) => e.groupId === groupId && e.type === type && (e.studentId || null) === studentId);

  // One group with its marks or a button for marking
  const Row = ({ group, type, locked }) => {
    const done = marked(group.id, type);
    return (
      <li className="flex flex-wrap items-center gap-3 border-t border-line/70 px-5 py-3.5 first:border-t-0">
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{group.projectTitle || group.name}</p>
          <p className="text-[13px] text-ink-3">{group.name}</p>
        </div>
        <AvatarStack people={group.members.map((m) => m.user)} size={26} />
        {done ? (
          <Badge tone="ok">
            <Check className="h-3 w-3" aria-hidden="true" /> {done.totalMarks} marks
          </Badge>
        ) : (
          <Badge tone="marigold">Not marked</Badge>
        )}
        <Button size="sm" variant={done ? "outline" : "primary"} onClick={() => setMarking({ group, type, locked })} disabled={locked}>
          {locked ? <Lock className="h-3.5 w-3.5" aria-hidden="true" /> : null}
          {locked ? "Locked" : done ? "Edit marks" : "Give marks"}
        </Button>
      </li>
    );
  };

  return (
    <>
      <PageHeader title="Evaluations" subtitle="Marks for the presentations of panels you're on. You never evaluate groups you supervise." />

      <div className="space-y-5">
        {internal.length > 0 && (
          <Panel title="Internal evaluation, your groups" bodyClassName="p-0 pt-3">
            <ul>
              {internal.map((g) => (
                <Row key={g.id} group={g} type="INTERNAL" locked={g.session.resultsPublished} />
              ))}
            </ul>
          </Panel>
        )}

        {panels.length === 0 ? (
          <Panel>
            <EmptyState icon={ClipboardCheck} title="You're not on an evaluation panel yet" text="When the coordinator adds you to a mid or final panel, those groups appear here." />
          </Panel>
        ) : (
          panels.map((p, i) => (
            <motion.div key={p.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
              <Panel
                title={p.name}
                action={
                  <span className="flex flex-wrap items-center gap-3 text-[13px] text-ink-2">
                    <Badge tone="forest">{TYPE_LABEL[p.type]}</Badge>
                    {p.scheduledAt && (
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                        {fmtDate(p.scheduledAt)}
                      </span>
                    )}
                    {p.venue && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        {p.venue}
                      </span>
                    )}
                  </span>
                }
                bodyClassName="p-0 pt-3"
              >
                <ul>
                  {p.groups.map((pg) => (
                    <Row key={pg.group.id} group={pg.group} type={p.type} locked={p.session.resultsPublished} />
                  ))}
                </ul>
              </Panel>
            </motion.div>
          ))
        )}
      </div>

      <MarkingModal target={marking} rubrics={rubrics} existing={marking && marked(marking.group.id, marking.type)} onClose={() => setMarking(null)} />
    </>
  );
}

// Popup for entering marks, one box for each criterion of the rubric
function MarkingModal({ target, rubrics, existing, onClose }) {
  // Only rubrics of the same stage and department
  const options = useMemo(() => (target ? rubrics.filter((r) => r.type === target.type && r.departmentId === target.group.departmentId) : []), [target, rubrics]);
  const [rubricId, setRubricId] = useState("");
  const [scores, setScores] = useState({});
  const [comments, setComments] = useState("");
  const [loadedFor, setLoadedFor] = useState(null);

  const key = target ? `${target.group.id}:${target.type}` : null;
  // The popup was opened for another group: start with an empty form
  if (key !== loadedFor) {
    setLoadedFor(key);
    setRubricId(existing?.rubricId || options[0]?.id || "");
    setScores({});
    setComments("");
  }
  const rubric = options.find((r) => r.id === rubricId);
  const criteria = Array.isArray(rubric?.criteria) ? rubric.criteria : [];
  // Sum of the marks typed so far
  const total = criteria.reduce((s, c) => s + (Number(scores[c.name]) || 0), 0);
  // Every criterion needs a mark that isn't above its maximum
  const complete = criteria.length > 0 && criteria.every((c) => scores[c.name] !== undefined && scores[c.name] !== "" && Number(scores[c.name]) <= c.maxMarks);

  const save = useAction(
    () =>
      api.post("/supervisor/evaluations", {
        groupId: target.group.id,
        type: target.type,
        rubricId,
        scores: Object.fromEntries(criteria.map((c) => [c.name, Number(scores[c.name])])),
        ...(comments.trim() && { comments: comments.trim() }),
      }),
    { success: "Marks saved", invalidate: [["supervisor", "evaluations"]], onSuccess: onClose }
  );

  return (
    <Modal
      open={!!target}
      onClose={onClose}
      width={600}
      title={target && `${TYPE_LABEL[target.type]}: ${target.group.name}`}
      description={existing ? "Re-enter the marks to update your previous evaluation." : "Marks are saved for the whole group."}
      footer={
        <>
          <span className="mr-auto self-center text-[14px]">
            Total <span className="num text-[18px] font-semibold">{total}</span>
            <span className="text-ink-3"> / {rubric?.totalMarks ?? 0}</span>
          </span>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!complete}>
            Save marks
          </Button>
        </>
      }
    >
      {options.length === 0 ? (
        <p className="text-sm text-ink-2">The coordinator hasn't created a rubric for this evaluation yet.</p>
      ) : (
        <div className="space-y-4">
          {options.length > 1 && (
            <SelectField label="Rubric" name="rubric" value={rubricId} onChange={(e) => setRubricId(e.target.value)}>
              {options.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </SelectField>
          )}
          <ul className="space-y-3">
            {criteria.map((c) => {
              const v = scores[c.name] ?? "";
              const over = v !== "" && Number(v) > c.maxMarks;
              return (
                <li key={c.name} className="flex items-center gap-3">
                  <label htmlFor={`s-${c.name}`} className="flex-1 text-[14.5px]">
                    {c.name}
                    {c.description && <span className="block text-[12.5px] text-ink-3">{c.description}</span>}
                  </label>
                  <input
                    id={`s-${c.name}`}
                    type="number"
                    min={0}
                    max={c.maxMarks}
                    step="0.5"
                    value={v}
                    onChange={(e) => setScores((s) => ({ ...s, [c.name]: e.target.value }))}
                    className={clsx("num h-10 w-20 rounded-tile border bg-surface px-2.5 text-right text-[15px] focus:outline-none focus:ring-4 focus:ring-forest/10", over ? "border-risk" : "border-line-strong focus:border-forest")}
                  />
                  <span className="w-10 text-[13px] text-ink-3">/ {c.maxMarks}</span>
                </li>
              );
            })}
          </ul>
          <Textarea label="Comments (optional)" name="comments" value={comments} onChange={(e) => setComments(e.target.value)} maxLength={3000} className="min-h-[80px]" />
        </div>
      )}
    </Modal>
  );
}
