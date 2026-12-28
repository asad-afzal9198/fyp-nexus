"use client";

// Supervisor allocation: the coordinator gives a supervisor to groups that have none

import clsx from "clsx";
import { useState } from "react";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { GitBranch, AlertTriangle, CheckCircle2 } from "lucide-react";
import { api, get } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import { fmtDate } from "@/lib/format";
import { useSessionPicker } from "@/components/admin/SessionPicker";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Bar from "@/components/ui/Bar";
import Modal from "@/components/ui/Modal";
import { AvatarStack } from "@/components/ui/Avatar";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

export default function AllocationPage() {
  const sp = useSessionPicker();
  const [assigning, setAssigning] = useState(null);
  const q = useQuery({ queryKey: ["admin", "allocation", sp.sessionId], queryFn: () => get("/admin/allocation", { sessionId: sp.sessionId }), enabled: !!sp.sessionId });

  if (sp.loading || q.isLoading) return <DashboardSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  if (!q.data) return null;
  const { unallocatedGroups: groups, supervisors, deadlinePassed, session } = q.data;

  return (
    <>
      <PageHeader title="Supervisor allocation" subtitle={`Allocation deadline: ${fmtDate(session.allocationDeadline)}`} actions={sp.picker} />
      {deadlinePassed && groups.length > 0 && (
        <p className="mb-5 flex items-center gap-2.5 rounded-panel border border-risk/30 bg-risk-tint px-4 py-3 text-sm">
          <AlertTriangle className="h-4 w-4 text-risk" aria-hidden="true" /> The deadline has passed. Assign a supervisor to each group below.
        </p>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section>
          <h2 className="mb-3 text-[17px] font-semibold">Groups that need a supervisor ({groups.length})</h2>
          {groups.length === 0 ? (
            <Panel>
              <EmptyState icon={CheckCircle2} title="Every group has a supervisor" />
            </Panel>
          ) : (
            <ul className="space-y-3">
              {groups.map((g, i) => (
                <motion.li key={g.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="panel p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{g.name}</p>
                      <p className="text-[13px] text-ink-2">{g.members.map((m) => `${m.user.name} (${m.user.studentProfile?.rollNumber})`).join(", ")}</p>
                    </div>
                    <AvatarStack people={g.members.map((m) => m.user)} size={28} />
                  </div>
                  {g.supervisor && <p className="mt-2 text-[13.5px] text-warn">{g.supervisor.name}'s account is deactivated. Choose a new supervisor.</p>}
                  {g.requests[0]?.projectIdea && <p className="mt-2 line-clamp-2 text-[14px] text-ink-2">Idea: {g.requests[0].projectIdea}</p>}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {g.pendingRequests > 0 && <Badge tone="marigold">{g.pendingRequests} pending</Badge>}
                    {g.rejections > 0 && <Badge tone="risk">{g.rejections} declined</Badge>}
                    <Button size="sm" className="ml-auto" onClick={() => setAssigning(g)}>
                      Assign supervisor
                    </Button>
                  </div>
                </motion.li>
              ))}
            </ul>
          )}
        </section>

        <Panel title="Supervisor capacity" className="self-start">
          <ul className="space-y-3.5">
            {supervisors.map((s, i) => (
              <li key={s.id}>
                <div className="mb-1 flex items-center justify-between text-[14px]">
                  <span className="truncate">{s.name}</span>
                  <span className={clsx("num font-semibold", !s.capacity.available && "text-warn")}>
                    {s.capacity.current}/{s.capacity.max}
                  </span>
                </div>
                <Bar value={s.capacity.current} max={s.capacity.max} tone={s.capacity.available ? "forest" : "warn"} height={6} delay={i * 0.04} />
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <AssignModal group={assigning} supervisors={supervisors} onClose={() => setAssigning(null)} />
    </>
  );
}

// Popup for choosing a supervisor for one group
function AssignModal({ group, supervisors, onClose }) {
  const [picked, setPicked] = useState("");
  const sup = supervisors.find((s) => s.id === picked);
  const full = sup && !sup.capacity.available;
  // Saves the chosen supervisor
  const assign = useAction(() => api.post(`/admin/groups/${group.id}/assign-supervisor`, { supervisorId: picked, ...(full && { force: true }) }), {
    invalidate: [["admin"]],
    onSuccess: () => {
      setPicked("");
      onClose();
    },
  });
  return (
    <Modal
      open={!!group}
      onClose={onClose}
      title={`Assign a supervisor to ${group?.name}`}
      description="The group and the supervisor are both notified."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => assign.mutate()} loading={assign.isPending} disabled={!picked}>
            {full ? "Assign over capacity" : "Assign"}
          </Button>
        </>
      }
    >
      <ul className="scrollbar-thin max-h-[50vh] space-y-2 overflow-y-auto">
        {supervisors.map((s) => (
          <li key={s.id}>
            <label className={clsx("flex cursor-pointer items-center gap-3 rounded-tile border px-3.5 py-3 transition-colors", picked === s.id ? "border-forest bg-forest-mist/50" : "border-line hover:border-line-strong")}>
              <input type="radio" name="sup" checked={picked === s.id} onChange={() => setPicked(s.id)} className="accent-[#12392D]" />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{s.name}</p>
                <p className="truncate text-[12.5px] text-ink-3">{s.supervisorProfile?.researchAreas?.join(", ") || "No research areas listed"}</p>
              </div>
              <span className={clsx("num text-[13px]", s.capacity.available ? "text-ink-2" : "font-semibold text-warn")}>
                {s.capacity.current}/{s.capacity.max}
              </span>
            </label>
          </li>
        ))}
      </ul>
      {full && <p className="mt-3 text-[13px] text-warn">This supervisor is at full capacity. You can still assign them if needed.</p>}
    </Modal>
  );
}
