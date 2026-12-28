"use client";

// Meetings: book a time with the supervisor and keep a log of each meeting

import clsx from "clsx";
import { useState } from "react";
import { motion } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarCheck, Sparkles, Check, X, CalendarPlus, Clock } from "lucide-react";
import { format, isSameDay } from "date-fns";
import { api, get, errorMessage } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import { fmtDate } from "@/lib/format";
import { useWorkspace } from "@/components/workspace/WorkspaceContext";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Place from "@/components/ui/Place";
import Badge from "@/components/ui/Badge";
import Modal from "@/components/ui/Modal";
import { Input, Textarea } from "@/components/ui/Field";
import { Avatar } from "@/components/ui/Avatar";
import { Skeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

const STATUS = { PENDING: ["marigold", "Waiting for approval"], APPROVED: ["ok", "Approved"], REJECTED: ["risk", "Not approved"] };

export default function MeetingsPage() {
  const { groupId, myAccess } = useWorkspace();
  const q = useQuery({ queryKey: ["group", groupId, "meetings"], queryFn: () => get(`/groups/${groupId}/meetings`) });
  const [reviewing, setReviewing] = useState(null);

  if (q.isLoading) return <Skeleton className="h-96" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;

  return (
    <div className={clsx("grid gap-5", myAccess === "member" && "lg:grid-cols-[minmax(0,1fr)_360px]")}>
      <div className="min-w-0 space-y-4">
        {["member", "supervisor"].includes(myAccess) && <Bookings groupId={groupId} myAccess={myAccess} />}
        {q.data.meetings.length === 0 ? (
          <Panel>
            <EmptyState icon={CalendarCheck} title="No meetings logged" text="After each meeting with your supervisor, record what was discussed and the next steps." />
          </Panel>
        ) : (
          q.data.meetings.map((m, i) => <MeetingCard key={m.id} m={m} i={i} groupId={groupId} myAccess={myAccess} onReview={() => setReviewing(m)} />)
        )}
      </div>
      {myAccess === "member" && <LogMeeting groupId={groupId} />}
      <ReviewModal meeting={reviewing} groupId={groupId} onClose={() => setReviewing(null)} />
    </div>
  );
}

// One meeting log with its status and summary
function MeetingCard({ m, i, groupId, myAccess, onReview }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [tone, label] = STATUS[m.status];

  // Asks for a summary and makes tasks from the next steps
  async function summarize() {
    setBusy(true);
    try {
      const { data } = await api.post(`/groups/${groupId}/meetings/${m.id}/ai-summary`, { createTasks: true });
      toast.success(`Summary ready${data.createdTasks?.length ? `, ${data.createdTasks.length} tasks created` : ""}`);
      qc.invalidateQueries({ queryKey: ["group", groupId] });
    } catch (err) {
      toast.error(err.response?.status === 503 ? "AI summaries aren't switched on yet. They arrive with the AI features." : errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <motion.article initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="panel p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-tile bg-forest-mist text-center leading-none text-forest">
            <span className="num text-[18px] font-semibold">{new Date(m.meetingDate).getDate()}</span>
            <span className="text-[11px]">{new Date(m.meetingDate).toLocaleString("en", { month: "short" })}</span>
          </div>
          <div>
            <p className="font-medium">Meeting on {fmtDate(m.meetingDate)}</p>
            <p className="inline-flex items-center gap-1.5 text-[13px] text-ink-3">
              <Avatar name={m.createdBy.name} size={18} /> Logged by {m.createdBy.name}
            </p>
          </div>
        </div>
        <Badge tone={tone} dot>
          {label}
        </Badge>
      </header>

      <div className="mt-4 space-y-3 text-[14.5px]">
        <div>
          <h3 className="mb-0.5 text-[13px] font-medium text-ink-2">Discussed</h3>
          <p className="whitespace-pre-line">{m.discussion}</p>
        </div>
        {m.nextSteps && (
          <div>
            <h3 className="mb-0.5 text-[13px] font-medium text-ink-2">Next steps</h3>
            <p className="whitespace-pre-line">{m.nextSteps}</p>
          </div>
        )}
        {m.aiSummary && (
          <div className="rounded-tile bg-marigold-tint/50 p-3.5">
            <h3 className="mb-0.5 flex items-center gap-1.5 text-[13px] font-medium text-marigold-deep">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> AI summary
            </h3>
            <p className="whitespace-pre-line text-ink-2">{m.aiSummary}</p>
          </div>
        )}
        {m.supervisorComment && (
          <p className="rounded-tile bg-paper px-3.5 py-2.5 text-ink-2">
            <span className="font-medium text-ink">Supervisor: </span>
            {m.supervisorComment}
          </p>
        )}
      </div>

      <footer className="mt-4 flex flex-wrap gap-2">
        {!m.aiSummary && ["member", "supervisor"].includes(myAccess) && (
          <Button variant="ghost" size="sm" onClick={summarize} loading={busy}>
            <Sparkles className="h-4 w-4" aria-hidden="true" /> Turn notes into tasks
          </Button>
        )}
        {myAccess === "supervisor" && m.status === "PENDING" && (
          <Button size="sm" onClick={onReview}>
            Review log
          </Button>
        )}
      </footer>
    </motion.article>
  );
}

// Form for writing what was discussed
function LogMeeting({ groupId }) {
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({ meetingDate: today, discussion: "", nextSteps: "" });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const save = useAction(() => api.post(`/groups/${groupId}/meetings`, { meetingDate: form.meetingDate, discussion: form.discussion.trim(), ...(form.nextSteps.trim() && { nextSteps: form.nextSteps.trim() }) }), {
    success: "Meeting logged. Your supervisor will approve it.",
    invalidate: [["group", groupId]],
    onSuccess: () => setForm({ meetingDate: today, discussion: "", nextSteps: "" }),
  });
  return (
    <Panel title="Log a meeting" className="self-start lg:sticky lg:top-36">
      <div className="space-y-4">
        <Input label="Date" name="meetingDate" type="date" max={today} value={form.meetingDate} onChange={set("meetingDate")} />
        <Textarea label="What was discussed" name="discussion" value={form.discussion} onChange={set("discussion")} maxLength={5000} />
        <Textarea label="Next steps (optional)" name="nextSteps" value={form.nextSteps} onChange={set("nextSteps")} maxLength={3000} className="min-h-[80px]" placeholder="Who does what before the next meeting" />
        <Button className="w-full" onClick={() => save.mutate()} loading={save.isPending} disabled={!form.discussion.trim()}>
          Log meeting
        </Button>
      </div>
    </Panel>
  );
}

// Popup where the supervisor approves or rejects a log
function ReviewModal({ meeting, groupId, onClose }) {
  const [comment, setComment] = useState("");
  const review = useAction((status) => api.patch(`/groups/${groupId}/meetings/${meeting.id}/review`, { status, comment: comment.trim() || undefined }), {
    success: (_, s) => (s === "APPROVED" ? "Meeting log approved" : "Meeting log rejected"),
    invalidate: [["group", groupId], ["supervisor"]],
    onSuccess: () => {
      setComment("");
      onClose();
    },
  });
  return (
    <Modal
      open={!!meeting}
      onClose={onClose}
      title="Review meeting log"
      description={meeting && `Meeting on ${fmtDate(meeting.meetingDate)}`}
      footer={
        <>
          <Button variant="outline" onClick={() => review.mutate("REJECTED")} loading={review.isPending && review.variables === "REJECTED"}>
            <X className="h-4 w-4" aria-hidden="true" /> Reject
          </Button>
          <Button onClick={() => review.mutate("APPROVED")} loading={review.isPending && review.variables === "APPROVED"}>
            <Check className="h-4 w-4" aria-hidden="true" /> Approve
          </Button>
        </>
      }
    >
      <Textarea label="Comment (optional)" name="comment" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} className="min-h-[80px]" />
    </Modal>
  );
}

// ---------------- Meeting booking ----------------

// Coming meetings; a group can have two at a time
function Bookings({ groupId, myAccess }) {
  const list = useQuery({ queryKey: ["group", groupId, "bookings"], queryFn: () => get(`/groups/${groupId}/bookings`) });
  const [picking, setPicking] = useState(false);
  const cancel = useAction((id) => api.post(`/groups/${groupId}/bookings/${id}/cancel`), { success: "Meeting cancelled", invalidate: [["group", groupId], ["schedule"]] });
  const upcoming = (list.data?.bookings || []).filter((b) => b.status === "BOOKED" && new Date(b.endsAt) > new Date()).sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));

  return (
    <Panel
      title="Upcoming meetings"
      action={
        myAccess === "member" && (
          <Button size="sm" className="shrink-0 whitespace-nowrap" onClick={() => setPicking(true)} disabled={upcoming.length >= 2}>
            <CalendarPlus className="h-4 w-4" aria-hidden="true" /> Book a meeting
          </Button>
        )
      }
    >
      {upcoming.length === 0 ? (
        <p className="text-sm text-ink-2">{myAccess === "member" ? "Book a time in your supervisor's office hours instead of arranging it by message." : "No upcoming meetings with this group."}</p>
      ) : (
        <ul className="space-y-2.5">
          {upcoming.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center gap-3 rounded-tile border border-line px-3.5 py-2.5">
              <Clock className="h-4 w-4 text-forest" aria-hidden="true" />
              <span className="font-medium">{format(new Date(b.startsAt), "EEE d MMM, h:mm a")}</span>
              {b.location && (
                <Place className="text-[13px]">{b.location}</Place>
              )}
              {b.agenda && <span className="min-w-0 text-[13px] text-ink-2 [overflow-wrap:anywhere]">{b.agenda}</span>}
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => cancel.mutate(b.id)}>
                Cancel
              </Button>
            </li>
          ))}
        </ul>
      )}
      {upcoming.length >= 2 && myAccess === "member" && <p className="mt-2 text-[12.5px] text-ink-3">You can have two upcoming meetings at a time.</p>}
      {myAccess === "member" && <SlotPicker open={picking} onClose={() => setPicking(false)} groupId={groupId} />}
    </Panel>
  );
}

// Popup with the free times of the supervisor
function SlotPicker({ open, onClose, groupId }) {
  const q = useQuery({ queryKey: ["group", groupId, "slots"], queryFn: () => get(`/groups/${groupId}/booking-slots`), enabled: open, refetchOnMount: "always" });
  const [chosen, setChosen] = useState(null);
  const [agenda, setAgenda] = useState("");
  const book = useAction(() => api.post(`/groups/${groupId}/bookings`, { startsAt: chosen, ...(agenda.trim() && { agenda: agenda.trim() }) }), {
    success: "Meeting booked. Your supervisor has been notified.",
    invalidate: [["group", groupId], ["schedule"]],
    onSuccess: () => {
      setChosen(null);
      setAgenda("");
      onClose();
    },
  });

  // Groups the free times by day
  const days = [];
  for (const s of q.data?.slots || []) {
    const d = new Date(s.startsAt);
    const last = days[days.length - 1];
    if (last && isSameDay(last.date, d)) last.slots.push(s);
    else days.push({ date: d, slots: [s] });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      width={620}
      title="Book a meeting"
      description="Open times in your supervisor's office hours over the next two weeks"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => book.mutate()} loading={book.isPending} disabled={!chosen}>
            Book {chosen ? format(new Date(chosen), "EEE d MMM, h:mm a") : "meeting"}
          </Button>
        </>
      }
    >
      {q.isLoading ? (
        <p className="text-sm text-ink-2">Finding open times…</p>
      ) : !q.data?.hasOfficeHours ? (
        <p className="text-sm text-ink-2">Your supervisor hasn't set office hours yet. Message them in the chat to agree on a time.</p>
      ) : days.length === 0 ? (
        <p className="text-sm text-ink-2">No open times in the next two weeks. Try again later or message your supervisor.</p>
      ) : (
        <div className="space-y-4">
          <div className="scrollbar-thin max-h-[42vh] space-y-4 overflow-y-auto pr-1">
            {days.map((d) => (
              <div key={d.date.toISOString()}>
                <p className="mb-2 text-[13px] font-medium text-ink-2">{format(d.date, "EEEE, d MMMM")}</p>
                <div className="flex flex-wrap gap-2">
                  {d.slots.map((s) => {
                    const on = chosen === s.startsAt;
                    return (
                      <button
                        key={s.startsAt}
                        onClick={() => setChosen(s.startsAt)}
                        aria-pressed={on}
                        className={clsx("flex max-w-full flex-wrap items-baseline gap-x-1.5 rounded-tile border px-3 py-2 text-left text-[14px] transition-colors", on ? "border-forest bg-forest text-white" : "border-line-strong hover:border-forest/50")}
                      >
                        <span className="num font-semibold">{format(new Date(s.startsAt), "h:mm a")}</span>
                        {s.location && <span className={clsx("min-w-0 text-[12px] [overflow-wrap:anywhere]", on ? "text-white/75" : "text-ink-3")}>{s.location}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <Textarea label="What do you want to discuss? (optional)" name="agenda" value={agenda} onChange={(e) => setAgenda(e.target.value)} maxLength={500} className="min-h-[70px]" />
        </div>
      )}
    </Modal>
  );
}
