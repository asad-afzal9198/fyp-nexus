"use client";

// One session: its dates, status and milestones

import { use, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Trash2, Pencil } from "lucide-react";
import { api, get } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import { fmtDate, plural } from "@/lib/format";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Modal, { ConfirmDialog } from "@/components/ui/Modal";
import { Input, Textarea, Select } from "@/components/ui/Field";
import { Table, Td, Tr } from "@/components/admin/Table";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { ErrorState } from "@/components/ui/States";

export default function SessionDetail({ params }) {
  const { id } = use(params);
  const q = useQuery({ queryKey: ["admin", "session", id], queryFn: () => get(`/admin/sessions/${id}`) });
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  // Makes the session active, upcoming or closed
  const setStatus = useAction((status) => api.patch(`/admin/sessions/${id}`, { status }), { success: "Session updated", invalidate: [["admin"]] });
  const remove = useAction((mid) => api.delete(`/admin/milestones/${mid}`), { success: "Milestone deleted", invalidate: [["admin"]], onSuccess: () => setDeleting(null) });

  if (q.isLoading) return <DashboardSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const { session: s, totalWeightage } = q.data;

  return (
    <>
      <PageHeader
        title={s.name}
        subtitle={`${fmtDate(s.startDate)} to ${fmtDate(s.endDate)}, supervisor deadline ${fmtDate(s.allocationDeadline)}, ${plural(s._count.groups, "group")}`}
        actions={
          <Select id="sst" label="Status" value={s.status} onChange={(e) => setStatus.mutate(e.target.value)}>
            <option value="UPCOMING">Upcoming</option>
            <option value="ACTIVE">Active</option>
            <option value="CLOSED">Closed</option>
          </Select>
        }
      />
      <Panel
        title="Milestones"
        action={
          <div className="flex items-center gap-3">
            <Badge tone={totalWeightage === 100 ? "ok" : "warn"}>Weightage {totalWeightage}%</Badge>
            <Button size="sm" onClick={() => setEditing("new")}>
              <Plus className="h-4 w-4" aria-hidden="true" /> Add
            </Button>
          </div>
        }
        bodyClassName="p-0 pt-3"
      >
        <Table head={["#", "Milestone", "Due", "Weightage", ""]} minWidth={600}>
          {s.milestones.map((m) => (
            <Tr key={m.id}>
              <Td first className="num w-12 text-ink-3">
                {m.order}
              </Td>
              <Td>
                <p className="font-medium">{m.title}</p>
                {m.description && <p className="text-[12.5px] text-ink-3">{m.description}</p>}
              </Td>
              <Td>{fmtDate(m.dueDate)}</Td>
              <Td className="num">{m.weightage ?? 0}%</Td>
              <Td last>
                <div className="flex justify-end gap-1">
                  <Button variant="ghost" size="sm" onClick={() => setEditing(m)} aria-label={`Edit ${m.title}`}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setDeleting(m)} aria-label={`Delete ${m.title}`}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </Td>
            </Tr>
          ))}
        </Table>
      </Panel>
      <MilestoneModal sessionId={id} milestone={editing === "new" ? null : editing} open={!!editing} nextOrder={s.milestones.length + 1} onClose={() => setEditing(null)} />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} onConfirm={() => remove.mutate(deleting.id)} loading={remove.isPending} danger title={`Delete ${deleting?.title}?`} text="Milestones with tasks or submissions can't be deleted; edit them instead." confirmLabel="Delete" />
    </>
  );
}

// Popup for adding or editing a milestone
function MilestoneModal({ sessionId, milestone, open, nextOrder, onClose }) {
  const [f, setF] = useState({});
  const [loaded, setLoaded] = useState(null);
  const key = open ? milestone?.id || "new" : null;
  if (key !== loaded) {
    setLoaded(key);
    if (key) setF(milestone ? { title: milestone.title, description: milestone.description || "", dueDate: milestone.dueDate.slice(0, 10), weightage: milestone.weightage ?? 0, order: milestone.order } : { title: "", description: "", dueDate: "", weightage: 0, order: nextOrder });
  }
  // Makes a change handler for one field of the form
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const save = useAction(
    () => {
      const body = { title: f.title.trim(), dueDate: f.dueDate, weightage: Number(f.weightage) || 0, order: Number(f.order) || 1, ...(f.description?.trim() && { description: f.description.trim() }) };
      return milestone ? api.patch(`/admin/milestones/${milestone.id}`, body) : api.post(`/admin/sessions/${sessionId}/milestones`, body);
    },
    { success: "Milestone saved", invalidate: [["admin"]], onSuccess: onClose }
  );
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={milestone ? "Edit milestone" : "Add milestone"}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!f.title?.trim() || !f.dueDate}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input label="Title" name="mt" value={f.title || ""} onChange={set("title")} />
        <Textarea label="Description (optional)" name="md" value={f.description || ""} onChange={set("description")} className="min-h-[70px]" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input label="Due date" name="mdue" type="date" value={f.dueDate || ""} onChange={set("dueDate")} />
          <Input label="Weightage %" name="mw" type="number" min={0} max={100} value={f.weightage ?? 0} onChange={set("weightage")} />
          <Input label="Order" name="mo" type="number" min={1} value={f.order ?? 1} onChange={set("order")} />
        </div>
      </div>
    </Modal>
  );
}
