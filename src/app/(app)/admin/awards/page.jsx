"use client";

// Awards: the coordinator creates awards for archived projects and publishes them

import clsx from "clsx";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Trophy, Wand2, Plus, Trash2, Eye } from "lucide-react";
import { api, get } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import { useSessionPicker } from "@/components/admin/SessionPicker";
import { Table, Td, Tr } from "@/components/admin/Table";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Modal from "@/components/ui/Modal";
import { Input, SelectField } from "@/components/ui/Field";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

export default function AwardsPage() {
  const sp = useSessionPicker();
  const q = useQuery({ queryKey: ["admin", "awards"], queryFn: () => get("/admin/awards") });
  const [creating, setCreating] = useState(false);
  // Creates awards for the top three groups from their final scores
  const suggest = useAction(() => api.post(`/admin/sessions/${sp.sessionId}/awards/positions`), { invalidate: [["admin", "awards"]] });
  // Shows an award to everyone, or hides it again
  const publish = useAction(({ id, isPublished }) => api.patch(`/admin/awards/${id}/publish`, { isPublished }), { success: (_, v) => (v.isPublished ? "Published. The team has been notified." : "Unpublished"), invalidate: [["admin", "awards"]] });
  const remove = useAction((id) => api.delete(`/admin/awards/${id}`), { success: "Award removed", invalidate: [["admin", "awards"]] });

  if (q.isLoading || sp.loading) return <DashboardSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;

  return (
    <>
      <PageHeader
        title="Awards"
        subtitle="Batch positions and special awards for the Hall of Fame"
        actions={
          <>
            {sp.picker}
            <Button variant="outline" onClick={() => suggest.mutate()} loading={suggest.isPending} disabled={!sp.sessionId}>
              <Wand2 className="h-4 w-4" aria-hidden="true" /> Create 1st to 3rd from results
            </Button>
            <Button onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" /> Special award
            </Button>
          </>
        }
      />
      <p className="mb-4 text-[13px] text-ink-3">Awards go to archived projects. Archive the session on the Evaluation page first. New awards stay private until you publish them.</p>
      <Panel bodyClassName="p-0">
        {q.data.awards.length === 0 ? (
          <EmptyState icon={Trophy} title="No awards yet" text="Create the top three from the session's results, or add a special award." />
        ) : (
          <Table head={["Award", "Project", "Batch", "Status", ""]} minWidth={760}>
            {q.data.awards.map((a) => (
              <Tr key={a.id}>
                <Td first>
                  <span className="inline-flex items-center gap-2">
                    <span className={clsx("num grid h-8 w-8 place-items-center rounded-full text-[12px] font-semibold", a.type === "POSITION" ? (a.position === 1 ? "bg-marigold" : "bg-marigold-tint text-marigold-deep") : "bg-forest-mist text-forest")}>
                      {a.type === "POSITION" ? a.position : <Trophy className="h-3.5 w-3.5" aria-hidden="true" />}
                    </span>
                    <span className="font-medium">{a.title}</span>
                  </span>
                </Td>
                <Td>
                  <p>{a.archivedProject.title}</p>
                  <p className="text-[12.5px] text-ink-3">{a.archivedProject.teamMembers.join(", ")}</p>
                </Td>
                <Td className="text-ink-2">{a.archivedProject.batch || a.archivedProject.year}</Td>
                <Td>{a.isPublished ? <Badge tone="ok">Published</Badge> : <Badge>Private</Badge>}</Td>
                <Td last>
                  <div className="flex justify-end gap-1">
                    <Button size="sm" variant={a.isPublished ? "ghost" : "primary"} onClick={() => publish.mutate({ id: a.id, isPublished: !a.isPublished })}>
                      {!a.isPublished && <Eye className="h-4 w-4" aria-hidden="true" />}
                      {a.isPublished ? "Unpublish" : "Publish"}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => remove.mutate(a.id)} aria-label="Remove award">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </Td>
              </Tr>
            ))}
          </Table>
        )}
      </Panel>
      <AwardModal open={creating} onClose={() => setCreating(false)} />
    </>
  );
}

// Popup for creating a special award by hand
function AwardModal({ open, onClose }) {
  const projects = useQuery({ queryKey: ["admin", "archive"], queryFn: () => get("/admin/archive", { limit: 50 }), enabled: open });
  const [f, setF] = useState({ archivedProjectId: "", title: "Best Innovation" });
  const save = useAction(() => api.post("/admin/awards", { ...f, type: "SPECIAL" }), { success: "Award created", invalidate: [["admin", "awards"]], onSuccess: onClose });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Special award"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!f.archivedProjectId || !f.title.trim()}>
            Create award
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input label="Award title" name="atitle" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} hint="e.g. Best Innovation, Best AI Project, Best Industry Project" />
        <SelectField label="Project" name="aproj" value={f.archivedProjectId} onChange={(e) => setF({ ...f, archivedProjectId: e.target.value })}>
          <option value="">Choose an archived project</option>
          {(projects.data?.projects || []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.title} ({p.batch || p.year})
            </option>
          ))}
        </SelectField>
      </div>
    </Modal>
  );
}
