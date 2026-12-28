"use client";

// Evaluation: rubrics, panels, marks and publishing of results (coordinator)

import clsx from "clsx";
import { useState } from "react";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { Plus, Trash2, Eye, EyeOff, Archive, Users, CalendarDays, MapPin, Scale } from "lucide-react";
import { api, get } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import { fmtDate } from "@/lib/format";
import { useSessionPicker } from "@/components/admin/SessionPicker";
import { Table, Td, Tr } from "@/components/admin/Table";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Bar from "@/components/ui/Bar";
import Modal, { ConfirmDialog } from "@/components/ui/Modal";
import { Input, SelectField } from "@/components/ui/Field";
import { DashboardSkeleton, Skeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

const TYPE = { INTERNAL: "Internal", MID: "Mid", FINAL: "Final" };
const TABS = [
  ["results", "Results"],
  ["panels", "Panels"],
  ["rubrics", "Rubrics"],
];

// Shows one of the three tabs for the chosen session
export default function EvaluationAdmin() {
  const sp = useSessionPicker();
  const [tab, setTab] = useState("results");
  if (sp.loading) return <DashboardSkeleton />;
  if (sp.empty) return <Panel><EmptyState icon={Scale} title="Create a session first" action={<Button href="/admin/sessions">Sessions</Button>} /></Panel>;

  return (
    <>
      <PageHeader title="Evaluation" subtitle="Rubrics, panels, marks and published results" actions={sp.picker} />
      <div className="mb-5 segmented" role="tablist">
        {TABS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={clsx("rounded-[8px] px-3.5 py-1.5", tab === k ? "bg-forest text-white" : "text-ink-2 hover:text-ink")}>
            {l}
          </button>
        ))}
      </div>
      {tab === "results" && sp.sessionId && <Results sessionId={sp.sessionId} />}
      {tab === "panels" && sp.sessionId && <Panels sessionId={sp.sessionId} />}
      {tab === "rubrics" && <Rubrics />}
    </>
  );
}

// ---------------- Results ----------------

// Results tab: scores and ranking, publish or hide them, archive the session
function Results({ sessionId }) {
  const q = useQuery({ queryKey: ["admin", "results", sessionId], queryFn: () => get(`/admin/sessions/${sessionId}/results`) });
  const [confirm, setConfirm] = useState(null);
  // Publishes the results to students, or hides them again
  const publish = useAction((p) => api.post(`/admin/sessions/${sessionId}/results/publish`, { publish: p }), { invalidate: [["admin"]], onSuccess: () => setConfirm(null) });
  // Moves the groups of the session to the archive
  const archive = useAction(() => api.post(`/admin/sessions/${sessionId}/archive`), {
    success: (d) => `${d.archived} groups archived${d.skipped.length ? `, ${d.skipped.length} skipped` : ""}`,
    invalidate: [["admin"]],
    onSuccess: () => setConfirm(null),
  });

  if (q.isLoading) return <Skeleton className="h-80" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const { results, summary, session, weights } = q.data;
  const published = session.resultsPublished;
  const incomplete = summary.groups - summary.fullyMarked;
  const unfinished = incomplete ? `${incomplete} of ${summary.groups} groups ${incomplete === 1 ? "isn't" : "aren't"} fully marked. ` : "";
  const stages = ["INTERNAL", "MID", "FINAL"].filter((t) => weights[t] > 0);

  return (
    <>
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Box label="Groups" value={summary.groups} />
        <Box label="Fully marked" value={`${summary.fullyMarked} of ${summary.groups}`} tone={summary.fullyMarked === summary.groups ? "text-ok" : ""} />
        <Box label="Not marked at all" value={summary.notMarked} tone={summary.notMarked ? "text-warn" : ""} />
      </div>

      <Panel
        title="Ranking"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12.5px] text-ink-3">{stages.map((t) => `${TYPE[t]} ${weights[t]}%`).join(", ")}</span>
            <Button size="sm" variant={published ? "outline" : "primary"} onClick={() => setConfirm(published ? "hide" : "publish")}>
              {published ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
              {published ? "Hide results" : "Publish results"}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setConfirm("archive")}>
              <Archive className="h-4 w-4" aria-hidden="true" /> Archive session
            </Button>
          </div>
        }
        bodyClassName="p-0 pt-3"
      >
        {results.length === 0 ? (
          <EmptyState icon={Scale} title="No groups in this session" />
        ) : (
          <Table head={["Rank", "Project", ...stages.map((t) => TYPE[t]), "Score", ""]} minWidth={760}>
            {results.map((r) => (
              <Tr key={r.id}>
                <Td first>
                  {r.rank ? (
                    <span className={clsx("num grid h-8 w-8 place-items-center rounded-full text-[13px] font-semibold", r.rank === 1 ? "bg-marigold" : r.rank <= 3 ? "bg-marigold-tint text-marigold-deep" : "bg-paper text-ink-2")}>{r.rank}</span>
                  ) : (
                    <span className="text-ink-3">—</span>
                  )}
                </Td>
                <Td>
                  <p className="font-medium">{r.projectTitle || r.name}</p>
                  <p className="text-[12.5px] text-ink-3">
                    {r.name}, {r.supervisor?.name}
                  </p>
                </Td>
                {stages.map((t) => (
                  <Td key={t} className="num">
                    {r.stages[t] ? `${r.stages[t].percent}%` : <span className="text-ink-3">—</span>}
                  </Td>
                ))}
                <Td>
                  <div className="flex w-36 items-center gap-2">
                    <Bar value={r.finalScore || 0} height={6} tone="marigold" />
                    <span className="num w-12 text-right font-semibold">{r.finalScore ?? "—"}</span>
                  </div>
                </Td>
                <Td last>{!r.complete && <Badge tone="warn">Incomplete</Badge>}</Td>
              </Tr>
            ))}
          </Table>
        )}
      </Panel>

      <ConfirmDialog
        open={confirm === "publish" || confirm === "hide"}
        onClose={() => setConfirm(null)}
        onConfirm={() => publish.mutate(confirm === "publish")}
        loading={publish.isPending}
        title={confirm === "publish" ? "Publish results?" : "Hide results again?"}
        text={confirm === "publish" ? unfinished + (unfinished ? "They'll see their marks so far, without a final score or rank. " : "") + "Students see their marks and rank and get an email. Marks are locked while results are published." : "Students won't see results until you publish again, and supervisors can edit marks."}
        confirmLabel={confirm === "publish" ? (unfinished ? "Publish anyway" : "Publish") : "Hide"}
      />
      <ConfirmDialog
        open={confirm === "archive"}
        onClose={() => setConfirm(null)}
        onConfirm={() => archive.mutate()}
        loading={archive.isPending}
        title="Archive this session?"
        text={`${unfinished ? `${unfinished}They'll be archived without a final score. ` : ""}Every group with an approved proposal is added to the project archive with its final score. After that, its workspace can be read but not changed.`}
        confirmLabel="Archive groups"
      />
    </>
  );
}

const Box = ({ label, value, tone }) => (
  <div className="rounded-tile border border-line bg-surface p-4">
    <p className="text-[13px] text-ink-2">{label}</p>
    <p className={clsx("num mt-1 text-[26px] font-semibold leading-none", tone)}>{value}</p>
  </div>
);

// ---------------- Panels ----------------

// Panels tab: who evaluates which groups
function Panels({ sessionId }) {
  const q = useQuery({ queryKey: ["admin", "panels", sessionId], queryFn: () => get(`/admin/sessions/${sessionId}/panels`) });
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const remove = useAction((id) => api.delete(`/admin/panels/${id}`), { success: "Panel deleted", invalidate: [["admin", "panels"]], onSuccess: () => setDeleting(null) });

  if (q.isLoading) return <Skeleton className="h-64" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" aria-hidden="true" /> New panel
        </Button>
      </div>
      {q.data.panels.length === 0 ? (
        <Panel>
          <EmptyState icon={Users} title="No panels yet" text="Panels are groups of supervisors who mark mid and final presentations." />
        </Panel>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {q.data.panels.map((p, i) => (
            <motion.li key={p.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="panel p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-[17px] font-semibold">{p.name}</h3>
                  <p className="mt-0.5 flex flex-wrap gap-3 text-[13px] text-ink-2">
                    <Badge tone="forest">{TYPE[p.type]}</Badge>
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
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button variant="ghost" size="sm" onClick={() => setEditing(p)}>
                    Edit
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setDeleting(p)} aria-label="Delete panel">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <p className="mt-3 text-[13px] font-medium text-ink-2">Evaluators</p>
              <p className="text-[14px]">{p.members.map((m) => m.user.name).join(", ")}</p>
              <p className="mt-2 text-[13px] font-medium text-ink-2">Groups ({p.groups.length})</p>
              <p className="text-[14px] text-ink-2">{p.groups.map((g) => g.group.name).join(", ") || "None yet"}</p>
            </motion.li>
          ))}
        </ul>
      )}
      <PanelModal sessionId={sessionId} panel={editing === "new" ? null : editing} open={!!editing} onClose={() => setEditing(null)} />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} onConfirm={() => remove.mutate(deleting.id)} loading={remove.isPending} danger title={`Delete ${deleting?.name}?`} text="Marks already given stay saved." confirmLabel="Delete panel" />
    </>
  );
}

// Popup for creating or editing a panel
function PanelModal({ sessionId, panel, open, onClose }) {
  const sups = useQuery({ queryKey: ["admin", "users", { role: "SUPERVISOR", limit: 100 }], queryFn: () => get("/admin/users", { role: "SUPERVISOR", limit: 100, page: 1 }), enabled: open });
  const groups = useQuery({ queryKey: ["admin", "groups", { sessionId }], queryFn: () => get("/admin/groups", { sessionId }), enabled: open });
  const [f, setF] = useState(null);
  const [loaded, setLoaded] = useState(null);
  const key = open ? panel?.id || "new" : null;
  // The popup was opened for another panel: fill the form with its data
  if (key !== loaded) {
    setLoaded(key);
    if (key)
      setF(
        panel
          ? { name: panel.name, type: panel.type, scheduledAt: panel.scheduledAt?.slice(0, 10) || "", venue: panel.venue || "", memberIds: panel.members.map((m) => m.user.id), groupIds: panel.groups.map((g) => g.group.id) }
          : { name: "", type: "MID", scheduledAt: "", venue: "", memberIds: [], groupIds: [] }
      );
  }
  // Adds a person or group to the panel, or takes it out again
  const toggle = (k, id) => setF((s) => ({ ...s, [k]: s[k].includes(id) ? s[k].filter((x) => x !== id) : [...s[k], id] }));
  // Conflict of interest: an evaluator who supervises one of the chosen groups
  const groupList = groups.data?.groups || [];
  const conflicts = f
    ? groupList.filter((g) => f.groupIds.includes(g.id) && f.memberIds.includes(g.supervisorId)).map((g) => `${g.supervisor?.name} supervises ${g.name}`)
    : [];
  const save = useAction(
    () => {
      const body = { name: f.name.trim(), memberIds: f.memberIds, groupIds: f.groupIds, ...(f.venue.trim() && { venue: f.venue.trim() }), ...(f.scheduledAt && { scheduledAt: f.scheduledAt }) };
      return panel ? api.patch(`/admin/panels/${panel.id}`, body) : api.post("/admin/panels", { ...body, sessionId, type: f.type });
    },
    { success: "Panel saved", invalidate: [["admin", "panels"]], onSuccess: onClose }
  );
  if (!f) return null;

  // A small button that can be switched on and off
  const Chip = ({ on, onClick, children }) => (
    <button type="button" aria-pressed={on} onClick={onClick} className={clsx("rounded-full border px-3 py-1 text-[13px]", on ? "border-forest bg-forest text-white" : "border-line-strong text-ink-2 hover:border-forest/50")}>
      {children}
    </button>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      width={680}
      title={panel ? "Edit panel" : "New panel"}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!f.name.trim() || !f.memberIds.length || conflicts.length > 0}>
            Save panel
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label="Panel name" name="pname" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Panel A" />
          <SelectField label="Evaluation" name="ptype" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} disabled={!!panel}>
            <option value="MID">Mid evaluation</option>
            <option value="FINAL">Final evaluation</option>
          </SelectField>
          <Input label="Date (optional)" name="pdate" type="date" value={f.scheduledAt} onChange={(e) => setF({ ...f, scheduledAt: e.target.value })} />
          <Input label="Venue (optional)" name="pvenue" value={f.venue} onChange={(e) => setF({ ...f, venue: e.target.value })} placeholder="Lab 3" />
        </div>
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium text-ink-2">Evaluators ({f.memberIds.length})</legend>
          <div className="flex flex-wrap gap-2">
            {(sups.data?.users || []).map((u) => (
              <Chip key={u.id} on={f.memberIds.includes(u.id)} onClick={() => toggle("memberIds", u.id)}>
                {u.name}
              </Chip>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium text-ink-2">Groups to evaluate ({f.groupIds.length})</legend>
          <div className="flex flex-wrap gap-2">
            {groupList.filter((g) => g.supervisorId).map((g) => (
              <Chip key={g.id} on={f.groupIds.includes(g.id)} onClick={() => toggle("groupIds", g.id)}>
                {g.name}
                <span className="ml-1 opacity-60">({g.supervisor?.name?.split(" ").slice(-1)[0]})</span>
              </Chip>
            ))}
          </div>
        </fieldset>
        {conflicts.length > 0 && (
          <p className="rounded-tile border border-risk/30 bg-risk-tint px-3.5 py-2.5 text-[13.5px] text-risk" role="alert">
            Conflict of interest: {conflicts.join("; ")}. Remove the evaluator or the group, since supervisors can&apos;t evaluate their own groups.
          </p>
        )}
      </div>
    </Modal>
  );
}

// ---------------- Rubrics ----------------

// Rubrics tab: the criteria and maximum marks used by evaluators
function Rubrics() {
  const q = useQuery({ queryKey: ["admin", "rubrics"], queryFn: () => get("/admin/rubrics") });
  const [creating, setCreating] = useState(false);
  const remove = useAction((id) => api.delete(`/admin/rubrics/${id}`), { success: "Rubric deleted", invalidate: [["admin", "rubrics"]] });
  if (q.isLoading) return <Skeleton className="h-64" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setCreating(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" /> New rubric
        </Button>
      </div>
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {q.data.rubrics.map((r) => (
          <li key={r.id} className="panel p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold">{r.name}</h3>
                <Badge tone="forest" className="mt-1">
                  {TYPE[r.type]}
                </Badge>
              </div>
              {r._count.evaluations === 0 && (
                <Button variant="ghost" size="sm" onClick={() => remove.mutate(r.id)} aria-label="Delete rubric">
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
            <ul className="mt-4 space-y-2">
              {r.criteria.map((c) => (
                <li key={c.name} className="flex items-center gap-2 text-[14px]">
                  <span className="flex-1 text-ink-2">{c.name}</span>
                  <span className="num font-medium">{c.maxMarks}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 flex justify-between border-t border-line pt-2 text-[14px] font-semibold">
              Total <span className="num">{r.totalMarks}</span>
            </p>
            {r._count.evaluations > 0 && <p className="mt-1 text-[12px] text-ink-3">Used in {r._count.evaluations} evaluations</p>}
          </li>
        ))}
      </ul>
      <RubricModal open={creating} onClose={() => setCreating(false)} />
    </>
  );
}

// Popup for creating a rubric
function RubricModal({ open, onClose }) {
  const [name, setName] = useState("");
  const [type, setType] = useState("FINAL");
  const [rows, setRows] = useState([{ name: "", maxMarks: 10 }]);
  const total = rows.reduce((s, r) => s + (Number(r.maxMarks) || 0), 0);
  const save = useAction(() => api.post("/admin/rubrics", { name: name.trim(), type, criteria: rows.filter((r) => r.name.trim()).map((r) => ({ name: r.name.trim(), maxMarks: Number(r.maxMarks) })) }), {
    success: "Rubric created",
    invalidate: [["admin", "rubrics"]],
    onSuccess: () => {
      setName("");
      setRows([{ name: "", maxMarks: 10 }]);
      onClose();
    },
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New rubric"
      footer={
        <>
          <span className="mr-auto self-center text-[14px]">
            Total <span className="num font-semibold">{total}</span>
          </span>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!name.trim() || !rows.some((r) => r.name.trim())}>
            Create rubric
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_160px]">
          <Input label="Name" name="rname" value={name} onChange={(e) => setName(e.target.value)} placeholder="Final Evaluation" />
          <SelectField label="Used for" name="rtype" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="INTERNAL">Internal</option>
            <option value="MID">Mid</option>
            <option value="FINAL">Final</option>
          </SelectField>
        </div>
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium text-ink-2">Criteria</legend>
          <ul className="space-y-2">
            {rows.map((r, i) => (
              <li key={i} className="grid grid-cols-[1fr_90px_36px] gap-2">
                <input aria-label="Criterion" value={r.name} onChange={(e) => setRows((a) => a.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="e.g. Implementation" className="h-10 rounded-tile border border-line-strong px-3 text-[14px]" />
                <input aria-label="Max marks" type="number" min={1} max={100} value={r.maxMarks} onChange={(e) => setRows((a) => a.map((x, j) => (j === i ? { ...x, maxMarks: e.target.value } : x)))} className="num h-10 rounded-tile border border-line-strong px-2 text-right text-[14px]" />
                <button type="button" onClick={() => setRows((a) => (a.length > 1 ? a.filter((_, j) => j !== i) : a))} className="grid h-9 w-9 place-items-center rounded-md text-ink-3 hover:bg-risk-tint hover:text-risk" aria-label="Remove criterion">
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => setRows((a) => [...a, { name: "", maxMarks: 10 }])}>
            <Plus className="h-4 w-4" aria-hidden="true" /> Add criterion
          </Button>
        </fieldset>
      </div>
    </Modal>
  );
}
