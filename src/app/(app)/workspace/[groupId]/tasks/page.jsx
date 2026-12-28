"use client";

// Task board with four columns; cards can be dragged from one to another

import clsx from "clsx";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Calendar, Flag, Trash2, Pencil, ShieldCheck } from "lucide-react";
import { api, get, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAction } from "@/lib/useAction";
import { dueLabel, fmtShort } from "@/lib/format";
import { useWorkspace } from "@/components/workspace/WorkspaceContext";
import Button from "@/components/ui/Button";
import Modal, { ConfirmDialog } from "@/components/ui/Modal";
import { Input, Textarea, SelectField } from "@/components/ui/Field";
import { Avatar } from "@/components/ui/Avatar";
import { Skeleton } from "@/components/ui/Loader";
import { ErrorState } from "@/components/ui/States";

// The four columns of the board
const COLUMNS = [
  { key: "TODO", label: "To do", dot: "bg-line-strong" },
  { key: "IN_PROGRESS", label: "In progress", dot: "bg-marigold" },
  { key: "DONE", label: "Done", dot: "bg-forest" },
  { key: "VERIFIED", label: "Verified", dot: "bg-ok" },
];

export default function TasksPage() {
  const { user } = useAuth();
  const { groupId, group, milestones, myAccess } = useWorkspace();
  const qc = useQueryClient();
  const key = ["group", groupId, "tasks"];
  const q = useQuery({ queryKey: key, queryFn: () => get(`/groups/${groupId}/tasks`) });
  const [filter, setFilter] = useState("all");
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [dragOver, setDragOver] = useState(null);

  const isSupervisor = myAccess === "supervisor";
  const canEdit = ["member", "supervisor"].includes(myAccess);
  // Loads everything again that depends on tasks
  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: ["group", groupId] });
    qc.invalidateQueries({ queryKey: ["student", "dashboard"] });
  };

  // Mirrors the backend rules so the board never offers a move that will fail
  const canMove = (t, to) => {
    if (!canEdit) return false;
    if (isSupervisor) return true;
    if (to === "VERIFIED" || t.status === "VERIFIED") return false;
    return !t.assigneeId || t.assigneeId === user.id;
  };

  // Optimistic move: the card jumps at once and rolls back if the server refuses
  async function move(task, status) {
    if (task.status === status) return;
    if (!canMove(task, status)) return toast.error(status === "VERIFIED" ? "Only the supervisor can verify tasks." : "You can only move your own tasks.");
    const prev = qc.getQueryData(key);
    qc.setQueryData(key, (d) => ({ ...d, tasks: d.tasks.map((t) => (t.id === task.id ? { ...t, status } : t)) }));
    try {
      await api.patch(`/groups/${groupId}/tasks/${task.id}`, { status });
      if (status === "VERIFIED") toast.success(`Verified: ${task.title}`);
      refreshAll();
    } catch (err) {
      qc.setQueryData(key, prev);
      toast.error(errorMessage(err));
    }
  }

  const remove = useAction((id) => api.delete(`/groups/${groupId}/tasks/${id}`), { success: "Task deleted", invalidate: [["group", groupId]], onSuccess: () => setDeleting(null) });

  if (q.isLoading) return <Skeleton className="h-96" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const tasks = q.data.tasks.filter((t) => filter === "all" || t.assigneeId === user.id);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {myAccess === "member" ? (
          <div className="segmented" role="tablist" aria-label="Show tasks">
            {[
              ["all", "All tasks"],
              ["mine", "Assigned to me"],
            ].map(([k, label]) => (
              <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)} className={clsx("rounded-[8px] px-3 py-1.5", filter === k ? "bg-forest text-white" : "text-ink-2 hover:text-ink")}>
                {label}
              </button>
            ))}
          </div>
        ) : (
          <span />
        )}
        {canEdit && (
          <Button onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" aria-hidden="true" /> New task
          </Button>
        )}
      </div>
      {canEdit && <p className="mb-4 text-[13px] text-ink-3">Drag cards between columns, or use the menu on each card.{!isSupervisor && " Your supervisor moves finished work to Verified."}</p>}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {COLUMNS.map((col) => {
          const items = tasks.filter((t) => t.status === col.key);
          return (
            <section
              key={col.key}
              aria-label={col.label}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(col.key);
              }}
              onDragLeave={() => setDragOver(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(null);
                const t = q.data.tasks.find((x) => x.id === e.dataTransfer.getData("text/task"));
                if (t) move(t, col.key);
              }}
              className={clsx("flex min-h-[220px] flex-col rounded-panel border p-3 transition-colors", dragOver === col.key ? "border-forest bg-forest-mist/50" : "border-line bg-[#EEF0EB]")}
            >
              <header className="mb-3 flex items-center gap-2 px-1">
                <span className={clsx("h-2.5 w-2.5 rounded-full", col.dot)} aria-hidden="true" />
                <h2 className="text-[14px] font-semibold">{col.label}</h2>
                <span className="num ml-auto text-[13px] text-ink-3">{items.length}</span>
              </header>
              <ul className="flex flex-1 flex-col gap-2.5">
                <AnimatePresence initial={false}>
                  {items.map((t) => (
                    <TaskCard key={t.id} t={t} canMove={(to) => canMove(t, to)} onMove={(s) => move(t, s)} onEdit={() => setEditing(t)} onDelete={() => setDeleting(t)} userId={user.id} isSupervisor={isSupervisor} />
                  ))}
                </AnimatePresence>
                {items.length === 0 && <li className="grid flex-1 place-items-center rounded-tile border border-dashed border-line-strong/70 px-3 py-6 text-center text-[13px] text-ink-3">No tasks</li>}
              </ul>
            </section>
          );
        })}
      </div>

      <TaskModal open={!!editing} task={editing === "new" ? null : editing} onClose={() => setEditing(null)} groupId={groupId} members={group.members} milestones={milestones} onSaved={refreshAll} />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} onConfirm={() => remove.mutate(deleting.id)} loading={remove.isPending} danger title="Delete this task?" text={deleting?.title} confirmLabel="Delete task" />
    </>
  );
}

// One task card
function TaskCard({ t, canMove, onMove, onEdit, onDelete, userId, isSupervisor }) {
  // A card can be dragged only if it may go to another column
  const draggable = COLUMNS.some((c) => c.key !== t.status && canMove(c.key));
  const canChange = isSupervisor || t.createdById === userId;
  return (
    <motion.li
      layout
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ type: "spring", stiffness: 500, damping: 38 }}
      draggable={draggable}
      onDragStart={(e) => e.dataTransfer.setData("text/task", t.id)}
      className={clsx("rounded-tile border bg-surface p-3.5", t.isOverdue ? "border-risk/40" : "border-line", draggable && "cursor-grab active:cursor-grabbing")}
    >
      <div className="flex items-start gap-2">
        <p className="flex-1 text-[14.5px] font-medium leading-snug">{t.title}</p>
        {t.status === "VERIFIED" && <ShieldCheck className="h-4 w-4 shrink-0 text-ok" aria-label="Verified by supervisor" />}
      </div>
      {t.description && <p className="mt-1 line-clamp-2 text-[13px] text-ink-2">{t.description}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px]">
        {t.assignee ? (
          <span className="inline-flex items-center gap-1.5 text-ink-2">
            <Avatar name={t.assignee.name} size={20} />
            {t.assignee.id === userId ? "You" : t.assignee.name.split(" ")[0]}
          </span>
        ) : (
          <span className="text-ink-3">Unassigned</span>
        )}
        {t.dueDate && (
          <span className={clsx("inline-flex items-center gap-1", t.isOverdue ? "font-medium text-risk" : "text-ink-3")}>
            <Calendar className="h-3 w-3" aria-hidden="true" />
            {["DONE", "VERIFIED"].includes(t.status) ? fmtShort(t.dueDate) : dueLabel(t.dueDate)}
          </span>
        )}
        {t.milestone && (
          <span className="inline-flex items-center gap-1 text-ink-3">
            <Flag className="h-3 w-3" aria-hidden="true" />
            {t.milestone.title}
          </span>
        )}
      </div>
      <div className="mt-3 flex items-center gap-1 border-t border-line/70 pt-2.5">
        <label className="sr-only" htmlFor={`move-${t.id}`}>
          Move {t.title}
        </label>
        <select id={`move-${t.id}`} value={t.status} onChange={(e) => onMove(e.target.value)} className="h-7 flex-1 rounded-md border border-transparent bg-transparent px-1 text-[12.5px] text-ink-2 hover:border-line focus:border-forest focus:outline-none">
          {COLUMNS.map((c) => (
            <option key={c.key} value={c.key} disabled={c.key !== t.status && !canMove(c.key)}>
              {c.key === t.status ? c.label : `Move to ${c.label.toLowerCase()}`}
            </option>
          ))}
        </select>
        {canChange && (
          <>
            <button onClick={onEdit} className="grid h-7 w-7 place-items-center rounded-md text-ink-3 hover:bg-paper hover:text-ink" aria-label={`Edit ${t.title}`}>
              <Pencil className="h-3.5 w-3.5" />
            </button>
            {t._count?.submissions === 0 && (
              <button onClick={onDelete} className="grid h-7 w-7 place-items-center rounded-md text-ink-3 hover:bg-risk-tint hover:text-risk" aria-label={`Delete ${t.title}`}>
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </>
        )}
      </div>
    </motion.li>
  );
}

// Empty form for a new task
const BLANK = { title: "", description: "", dueDate: "", assigneeId: "", milestoneId: "" };

// Popup for creating or editing a task
function TaskModal({ open, task, onClose, groupId, members, milestones, onSaved }) {
  const [form, setForm] = useState(BLANK);
  const [loadedFor, setLoadedFor] = useState(null);
  // Load the form whenever the dialog opens for a different task (or closes)
  const id = open ? task?.id || "new" : null;
  if (id !== loadedFor) {
    setLoadedFor(id);
    if (id)
      setForm(
        task
          ? { title: task.title, description: task.description || "", dueDate: task.dueDate ? task.dueDate.slice(0, 10) : "", assigneeId: task.assigneeId || "", milestoneId: task.milestone?.id || "" }
          : BLANK
      );
  }
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = useAction(
    () => {
      if (task) {
        return api.patch(`/groups/${groupId}/tasks/${task.id}`, {
          title: form.title.trim(),
          description: form.description.trim() || null,
          dueDate: form.dueDate || null,
          assigneeId: form.assigneeId || null,
          milestoneId: form.milestoneId || null,
        });
      }
      const body = { title: form.title.trim() };
      if (form.description.trim()) body.description = form.description.trim();
      if (form.dueDate) body.dueDate = form.dueDate;
      if (form.assigneeId) body.assigneeId = form.assigneeId;
      if (form.milestoneId) body.milestoneId = form.milestoneId;
      return api.post(`/groups/${groupId}/tasks`, body);
    },
    { success: task ? "Task updated" : "Task created", invalidate: [["group", groupId]], onSuccess: () => (onSaved(), onClose()) }
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={task ? "Edit task" : "New task"}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!form.title.trim()}>
            {task ? "Save changes" : "Create task"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input label="Title" name="taskTitle" value={form.title} onChange={set("title")} maxLength={200} placeholder="e.g. Draw ER diagram" />
        <Textarea label="Details (optional)" name="taskDesc" value={form.description} onChange={set("description")} maxLength={3000} className="min-h-[80px]" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SelectField label="Assign to" name="assignee" value={form.assigneeId} onChange={set("assigneeId")}>
            <option value="">Unassigned</option>
            {members.map((m) => (
              <option key={m.user.id} value={m.user.id}>
                {m.user.name}
              </option>
            ))}
          </SelectField>
          <Input label="Due date" name="due" type="date" value={form.dueDate} onChange={set("dueDate")} />
        </div>
        <SelectField label="Milestone (optional)" name="milestone" value={form.milestoneId} onChange={set("milestoneId")}>
          <option value="">None</option>
          {milestones.map((m) => (
            <option key={m.id} value={m.id}>
              {m.title}
            </option>
          ))}
        </SelectField>
      </div>
    </Modal>
  );
}
