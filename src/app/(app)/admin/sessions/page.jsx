"use client";

// List of FYP sessions, and the form for creating a new one

import Link from "next/link";
import { useState } from "react";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { CalendarRange, Plus, Trash2, ChevronRight } from "lucide-react";
import { api, get } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import { fmtDate } from "@/lib/format";
import DepartmentSelect from "@/components/admin/DepartmentSelect";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Modal from "@/components/ui/Modal";
import { Input, SelectField } from "@/components/ui/Field";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

const STATUS = { ACTIVE: ["ok", "Active"], UPCOMING: ["marigold", "Upcoming"], CLOSED: ["neutral", "Closed"] };
// Milestones suggested for a new session; the weights add up to 100
const DEFAULT_MILESTONES = [
  { title: "Project Proposal", weightage: 10 },
  { title: "SRS Document", weightage: 15 },
  { title: "Design Document (SDS)", weightage: 15 },
  { title: "Mid Evaluation", weightage: 20 },
  { title: "Final Report", weightage: 15 },
  { title: "Final Defense", weightage: 25 },
];

export default function SessionsPage() {
  const q = useQuery({ queryKey: ["admin", "sessions"], queryFn: () => get("/admin/sessions") });
  const [creating, setCreating] = useState(false);
  if (q.isLoading) return <DashboardSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;

  return (
    <>
      <PageHeader
        title="Sessions"
        subtitle="Each session is one batch's FYP year, with its own milestones and deadlines"
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" /> New session
          </Button>
        }
      />
      {q.data.sessions.length === 0 ? (
        <Panel>
          <EmptyState icon={CalendarRange} title="No sessions yet" text="Create the first session to open group formation." />
        </Panel>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {q.data.sessions.map((s, i) => (
            <motion.li key={s.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
              <Link href={`/admin/sessions/${s.id}`} className="group block panel p-5 panel-link">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[19px] font-semibold group-hover:text-forest">{s.name}</h2>
                    <p className="text-[13px] text-ink-2">
                      {fmtDate(s.startDate)} to {fmtDate(s.endDate)}
                      {s.department && `, ${s.department.code}`}
                    </p>
                  </div>
                  <Badge tone={STATUS[s.status][0]} dot>
                    {STATUS[s.status][1]}
                  </Badge>
                </div>
                <div className="mt-4 flex items-center gap-6 text-[14px] text-ink-2">
                  <span>
                    <span className="num font-semibold text-ink">{s._count.groups}</span> {s._count.groups === 1 ? "group" : "groups"}
                  </span>
                  <span>
                    <span className="num font-semibold text-ink">{s._count.milestones}</span> {s._count.milestones === 1 ? "milestone" : "milestones"}
                  </span>
                  <ChevronRight className="ml-auto h-4 w-4 text-ink-3" aria-hidden="true" />
                </div>
              </Link>
            </motion.li>
          ))}
        </ul>
      )}
      <CreateSession open={creating} onClose={() => setCreating(false)} />
    </>
  );
}

// Popup for creating a session together with its milestones
function CreateSession({ open, onClose }) {
  const [f, setF] = useState({ name: "", startDate: "", endDate: "", allocationDeadline: "", status: "UPCOMING", departmentId: "" });
  const [ms, setMs] = useState(DEFAULT_MILESTONES.map((m) => ({ ...m, dueDate: "" })));
  // Makes a change handler for one field of the form
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e?.target ? e.target.value : e }));
  // Sum of the milestone weights
  const total = ms.reduce((s, m) => s + (Number(m.weightage) || 0), 0);
  const create = useAction(
    () =>
      api.post("/admin/sessions", {
        name: f.name.trim(),
        startDate: f.startDate,
        endDate: f.endDate,
        allocationDeadline: f.allocationDeadline,
        status: f.status,
        ...(f.departmentId && { departmentId: f.departmentId }),
        milestones: ms.filter((m) => m.title.trim() && m.dueDate).map((m, i) => ({ title: m.title.trim(), dueDate: m.dueDate, weightage: Number(m.weightage) || 0, order: i + 1 })),
      }),
    { success: "Session created", invalidate: [["admin"]], onSuccess: onClose }
  );
  const ok = f.name.trim() && f.startDate && f.endDate && f.allocationDeadline;

  return (
    <Modal
      open={open}
      onClose={onClose}
      width={720}
      title="New session"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => create.mutate()} loading={create.isPending} disabled={!ok}>
            Create session
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label="Name" name="sname" value={f.name} onChange={set("name")} placeholder="Spring 2027" />
          <SelectField label="Status" name="sstatus" value={f.status} onChange={set("status")}>
            <option value="UPCOMING">Upcoming</option>
            <option value="ACTIVE">Active (opens group formation)</option>
          </SelectField>
        </div>
        <DepartmentSelect value={f.departmentId} onChange={set("departmentId")} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input label="Starts" name="start" type="date" value={f.startDate} onChange={set("startDate")} />
          <Input label="Supervisor deadline" name="alloc" type="date" value={f.allocationDeadline} onChange={set("allocationDeadline")} />
          <Input label="Ends" name="end" type="date" value={f.endDate} onChange={set("endDate")} />
        </div>
        <fieldset>
          <legend className="mb-2 flex w-full items-center justify-between text-[13px] font-medium text-ink-2">
            Milestones
            <span className={total === 100 ? "text-ok" : "text-warn"}>Weightage total {total}%</span>
          </legend>
          <ul className="space-y-2">
            {ms.map((m, i) => (
              <li key={i} className="grid grid-cols-[1fr_140px_80px_36px] items-center gap-2">
                <input aria-label="Milestone title" value={m.title} onChange={(e) => setMs((a) => a.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} className="h-10 rounded-tile border border-line-strong px-3 text-[14px]" />
                <input aria-label="Due date" type="date" value={m.dueDate} onChange={(e) => setMs((a) => a.map((x, j) => (j === i ? { ...x, dueDate: e.target.value } : x)))} className="h-10 rounded-tile border border-line-strong px-2 text-[14px]" />
                <input aria-label="Weightage %" type="number" min={0} max={100} value={m.weightage} onChange={(e) => setMs((a) => a.map((x, j) => (j === i ? { ...x, weightage: e.target.value } : x)))} className="num h-10 rounded-tile border border-line-strong px-2 text-right text-[14px]" />
                <button type="button" onClick={() => setMs((a) => a.filter((_, j) => j !== i))} className="grid h-9 w-9 place-items-center rounded-md text-ink-3 hover:bg-risk-tint hover:text-risk" aria-label="Remove milestone">
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => setMs((a) => [...a, { title: "", dueDate: "", weightage: 0 }])}>
            <Plus className="h-4 w-4" aria-hidden="true" /> Add milestone
          </Button>
          <p className="mt-1 text-[12.5px] text-ink-3">Milestones without a due date are skipped. You can add or edit them later.</p>
        </fieldset>
      </div>
    </Modal>
  );
}
