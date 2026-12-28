"use client";

// List of formal requests, used by groups, supervisors and the coordinator

import clsx from "clsx";
import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, UserMinus, UserCog, Check, X } from "lucide-react";
import { api, get } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import { fmtDate, fmtAgo, todayInput } from "@/lib/format";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Modal from "@/components/ui/Modal";
import { Input, Textarea, SelectField } from "@/components/ui/Field";

// Label and icon for each type of request
export const TYPE = {
  DEADLINE_EXTENSION: { label: "Deadline extension", icon: CalendarClock },
  MEMBER_CHANGE: { label: "Member leaving", icon: UserMinus },
  SUPERVISOR_CHANGE: { label: "Supervisor change", icon: UserCog },
};
// Colour and label for each status
const STATUS = { PENDING: ["marigold", "Waiting"], APPROVED: ["ok", "Approved"], REJECTED: ["risk", "Declined"], CANCELLED: ["neutral", "Cancelled"] };

// One list for every audience. `decideBase` is "/supervisor" or "/admin" when the viewer can decide.
export default function RequestList({ requests, showGroup, decideBase, onCancel, currentUserId, invalidate = [] }) {
  const [deciding, setDeciding] = useState(null);
  return (
    <>
      <ul className="space-y-3">
        {requests.map((r, i) => {
          const t = TYPE[r.type];
          const Icon = t.icon;
          const [tone, label] = STATUS[r.status];
          const subject = r.task?.title || r.milestone?.title;
          return (
            <motion.li key={r.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.04 }} className="panel p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-forest-mist text-forest">
                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-semibold">
                      {t.label}
                      {subject && <span className="font-normal text-ink-2">: {subject}</span>}
                      {r.targetUser && <span className="font-normal text-ink-2">: {r.targetUser.name}</span>}
                    </p>
                    <p className="text-[13px] text-ink-3">
                      {showGroup && (
                        <Link href={`/workspace/${r.group.id}`} className="text-forest hover:underline">
                          {r.group.name}
                        </Link>
                      )}
                      {showGroup && ", "}
                      by {r.requester.name}, {fmtAgo(r.createdAt)}
                    </p>
                  </div>
                </div>
                <Badge tone={tone} dot>
                  {label}
                </Badge>
              </div>

              <p className="mt-3 whitespace-pre-line text-[14.5px]">{r.reason}</p>

              {r.type === "DEADLINE_EXTENSION" && (
                <p className="mt-2 text-[13.5px] text-ink-2">
                  Current deadline {fmtDate(r.task?.dueDate || r.milestone?.dueDate)}, asking for <strong className="text-ink">{fmtDate(r.requestedDate)}</strong>
                </p>
              )}
              {r.type === "SUPERVISOR_CHANGE" && r.group.supervisor && <p className="mt-2 text-[13.5px] text-ink-2">Current supervisor: {r.group.supervisor.name}</p>}

              {r.decidedBy && (
                <p className={clsx("mt-3 rounded-tile px-3.5 py-2.5 text-[14px]", r.status === "APPROVED" ? "bg-ok-tint/60" : "bg-risk-tint/50")}>
                  <span className="font-medium">{r.decidedBy.name}: </span>
                  {r.decisionNote || (r.status === "APPROVED" ? "Approved." : "Declined.")}
                </p>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-2">
                {r.canDecide && decideBase && (
                  <Button size="sm" onClick={() => setDeciding(r)}>
                    Decide
                  </Button>
                )}
                {r.status === "PENDING" && !r.canDecide && (
                  <span className="text-[13px] text-ink-3">{r.type === "DEADLINE_EXTENSION" && r.task ? "Waiting for the supervisor" : "Waiting for the FYP coordinator"}</span>
                )}
                {onCancel && r.status === "PENDING" && r.requester.id === currentUserId && (
                  <Button size="sm" variant="ghost" onClick={() => onCancel(r.id)}>
                    Cancel request
                  </Button>
                )}
              </div>
            </motion.li>
          );
        })}
      </ul>
      {decideBase && <DecideModal request={deciding} base={decideBase} onClose={() => setDeciding(null)} invalidate={invalidate} />}
    </>
  );
}

// Popup for approving or declining a request
function DecideModal({ request: r, base, onClose, invalidate }) {
  const [note, setNote] = useState("");
  const [date, setDate] = useState("");
  const [sup, setSup] = useState("");
  const sups = useQuery({ queryKey: ["admin", "users", { role: "SUPERVISOR", limit: 100 }], queryFn: () => get("/admin/users", { role: "SUPERVISOR", limit: 100, page: 1 }), enabled: r?.type === "SUPERVISOR_CHANGE" && base === "/admin" });

  const decide = useAction(
    (approve) =>
      api.post(`${base}/change-requests/${r.id}/decide`, {
        approve,
        ...(note.trim() && { note: note.trim() }),
        ...(approve && date && { newDueDate: date }),
        ...(approve && sup && { newSupervisorId: sup }),
      }),
    {
      invalidate: [["requests"], ...invalidate],
      onSuccess: () => {
        setNote("");
        setDate("");
        setSup("");
        onClose();
      },
    }
  );
  if (!r) return null;
  const needsSup = r.type === "SUPERVISOR_CHANGE";

  return (
    <Modal
      open={!!r}
      onClose={onClose}
      title={`${TYPE[r.type].label}: ${r.group.name}`}
      description={r.reason}
      footer={
        <>
          <Button variant="outline" onClick={() => decide.mutate(false)} loading={decide.isPending && decide.variables === false}>
            <X className="h-4 w-4" aria-hidden="true" /> Decline
          </Button>
          <Button onClick={() => decide.mutate(true)} loading={decide.isPending && decide.variables === true} disabled={needsSup && !sup}>
            <Check className="h-4 w-4" aria-hidden="true" /> Approve
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {r.type === "DEADLINE_EXTENSION" && (
          <Input label="New deadline" name="newDue" type="date" min={todayInput()} value={date} onChange={(e) => setDate(e.target.value)} hint={`Leave empty to grant what they asked for (${fmtDate(r.requestedDate)}).`} />
        )}
        {r.type === "MEMBER_CHANGE" && <p className="text-sm text-ink-2">Approving removes {r.targetUser?.name} from the group. Their unfinished tasks become unassigned.</p>}
        {needsSup && (
          <SelectField label="New supervisor" name="newSup" value={sup} onChange={(e) => setSup(e.target.value)}>
            <option value="">Choose a supervisor</option>
            {(sups.data?.users || [])
              .filter((u) => u.isActive && u.id !== r.group.supervisorId)
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
          </SelectField>
        )}
        <Textarea label="Note to the group (optional)" name="dnote" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} className="min-h-[80px]" />
      </div>
    </Modal>
  );
}
