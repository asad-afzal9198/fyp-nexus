"use client";

// Presentation schedule: builds panels and time slots automatically

import clsx from "clsx";
import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { format } from "date-fns";
import { Wand2, Plus, X, MapPin, AlertTriangle, Trash2, CalendarCheck, Presentation } from "lucide-react";
import { api, get, errorMessage } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import { useSessionPicker } from "@/components/admin/SessionPicker";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import { Input, ChipsInput } from "@/components/ui/Field";
import { ConfirmDialog } from "@/components/ui/Modal";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState } from "@/components/ui/States";

const TYPES = [
  ["FINAL", "Final presentations"],
  ["MID", "Mid presentations"],
];

export default function PresentationScheduler() {
  const sp = useSessionPicker();
  const qc = useQueryClient();
  const [type, setType] = useState("FINAL");
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [form, setForm] = useState({ days: [], newDay: "", startTime: "09:00", endTime: "16:00", slotMinutes: 20, breakMinutes: 5, rooms: ["Lab 1", "Lab 2"], evaluatorsPerPanel: 2, evaluatorIds: null });
  // Changes one setting of the form
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const sups = useQuery({ queryKey: ["admin", "users", { role: "SUPERVISOR", limit: 100 }], queryFn: () => get("/admin/users", { role: "SUPERVISOR", limit: 100, page: 1 }) });
  const existing = useQuery({ queryKey: ["admin", "schedule", sp.sessionId, type], queryFn: () => get(`/admin/sessions/${sp.sessionId}/schedule`, { type }), enabled: !!sp.sessionId });
  const supervisors = (sups.data?.users || []).filter((u) => u.isActive);
  // All active supervisors are evaluators until the coordinator changes the list
  const chosen = form.evaluatorIds ?? supervisors.map((s) => s.id);

  // Another type or session makes the old preview wrong, so remove it
  useEffect(() => setPlan(null), [type, sp.sessionId]);

  // The settings in the form that the API expects
  const body = () => ({
    type,
    days: [...form.days].sort(),
    startTime: form.startTime,
    endTime: form.endTime,
    slotMinutes: Number(form.slotMinutes),
    breakMinutes: Number(form.breakMinutes),
    rooms: form.rooms,
    evaluatorIds: chosen,
    evaluatorsPerPanel: Number(form.evaluatorsPerPanel),
    tzOffsetMinutes: new Date().getTimezoneOffset(),
  });
  const ready = form.days.length && form.rooms.length && chosen.length >= Number(form.evaluatorsPerPanel);

  // Shows the plan without saving it
  async function preview() {
    setBusy(true);
    try {
      const { data } = await api.post(`/admin/sessions/${sp.sessionId}/schedule/preview`, body());
      setPlan(data);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  // Saves the plan and notifies everyone
  async function save() {
    setBusy(true);
    try {
      const { data } = await api.post(`/admin/sessions/${sp.sessionId}/schedule`, { ...body(), replace: (existing.data?.panels?.length || 0) > 0 });
      toast.success(`${data.message}. Everyone has been notified.`);
      setPlan(null);
      qc.invalidateQueries({ queryKey: ["admin"] });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  // Removes the saved schedule
  const clear = useAction(() => api.delete(`/admin/sessions/${sp.sessionId}/schedule`, { params: { type } }), { invalidate: [["admin"]], onSuccess: () => setConfirmClear(false) });

  if (sp.loading || sups.isLoading) return <DashboardSkeleton />;
  if (sp.empty) return <Panel><EmptyState icon={Presentation} title="Create a session first" action={<Button href="/admin/sessions">Sessions</Button>} /></Panel>;

  const saved = existing.data?.panels || [];
  const shown = plan ? plan.panels.map((p) => ({ name: p.name, venue: p.room, members: p.members.map((m) => ({ user: m })), slots: p.slots.map((s) => ({ ...s, group: { name: s.groupName, projectTitle: s.projectTitle, supervisor: { name: s.supervisorName } } })) })) : saved;

  return (
    <>
      <PageHeader title="Presentation schedule" subtitle="Build panels and time slots automatically. Nobody is double-booked, and no supervisor evaluates their own group." actions={sp.picker} />

      <div className="mb-5 segmented" role="tablist">
        {TYPES.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={type === k} onClick={() => setType(k)} className={clsx("rounded-[8px] px-3.5 py-1.5", type === k ? "bg-forest text-white" : "text-ink-2 hover:text-ink")}>
            {l}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
        {/* Settings */}
        <Panel title="Settings" className="self-start">
          <div className="space-y-4">
            <fieldset>
              <legend className="mb-1.5 text-[13px] font-medium text-ink-2">Presentation days</legend>
              <div className="flex gap-2">
                <input type="date" aria-label="Add a day" value={form.newDay} onChange={(e) => set("newDay", e.target.value)} className="h-10 flex-1 rounded-tile border border-line-strong px-3 text-[14px]" />
                <Button
                  variant="outline"
                  onClick={() => {
                    if (form.newDay && !form.days.includes(form.newDay)) set("days", [...form.days, form.newDay].sort());
                    set("newDay", "");
                  }}
                  disabled={!form.newDay}
                  aria-label="Add day"
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {form.days.map((d) => (
                  <span key={d} className="inline-flex items-center gap-1 rounded-full bg-forest-mist py-0.5 pl-2.5 pr-1 text-[13px] text-forest">
                    {format(new Date(d + "T00:00:00"), "EEE d MMM")}
                    <button onClick={() => set("days", form.days.filter((x) => x !== d))} className="grid h-5 w-5 place-items-center rounded-full hover:bg-forest/10" aria-label={`Remove ${d}`}>
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                {!form.days.length && <span className="text-[13px] text-ink-3">Add at least one day</span>}
              </div>
            </fieldset>
            <div className="grid grid-cols-2 gap-3">
              <Input label="Starts" name="st" type="time" value={form.startTime} onChange={(e) => set("startTime", e.target.value)} />
              <Input label="Ends" name="et" type="time" value={form.endTime} onChange={(e) => set("endTime", e.target.value)} />
              <Input label="Minutes per group" name="slot" type="number" min={10} max={120} value={form.slotMinutes} onChange={(e) => set("slotMinutes", e.target.value)} />
              <Input label="Break between" name="brk" type="number" min={0} max={60} value={form.breakMinutes} onChange={(e) => set("breakMinutes", e.target.value)} />
            </div>
            <ChipsInput label="Rooms (one panel per room)" id="rooms" values={form.rooms} onChange={(v) => set("rooms", v)} max={20} placeholder="Type a room and press Enter" />
            <Input label="Evaluators per panel" name="epp" type="number" min={1} max={6} value={form.evaluatorsPerPanel} onChange={(e) => set("evaluatorsPerPanel", e.target.value)} />
            <fieldset>
              <legend className="mb-1.5 flex w-full justify-between text-[13px] font-medium text-ink-2">
                Evaluators <span className="font-normal text-ink-3">{chosen.length} chosen</span>
              </legend>
              <div className="flex flex-wrap gap-1.5">
                {supervisors.map((s) => {
                  const on = chosen.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      aria-pressed={on}
                      onClick={() => set("evaluatorIds", on ? chosen.filter((x) => x !== s.id) : [...chosen, s.id])}
                      className={clsx("rounded-full border px-2.5 py-1 text-[12.5px]", on ? "border-forest bg-forest text-white" : "border-line-strong text-ink-2 hover:border-forest/50")}
                    >
                      {s.name}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <Button className="w-full" onClick={preview} loading={busy && !plan} disabled={!ready}>
              <Wand2 className="h-4 w-4" aria-hidden="true" /> Build schedule
            </Button>
            <p className="text-[12.5px] text-ink-3">You'll see the full schedule before anything is saved. Only groups with an approved proposal are scheduled.</p>
          </div>
        </Panel>

        {/* Result */}
        <div className="min-w-0 space-y-4">
          {plan && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex flex-wrap items-center gap-3 rounded-panel border border-marigold/40 bg-marigold-tint px-4 py-3">
              <span className="flex-1 text-sm">
                <strong>Preview:</strong> {plan.summary.scheduled} of {plan.summary.groups} groups across {plan.summary.panels} panels, {plan.summary.slotsPerDay} slots per room per day.
                {saved.length > 0 && " Saving replaces the current schedule."}
              </span>
              <Button variant="ghost" size="sm" onClick={() => setPlan(null)}>
                Discard
              </Button>
              <Button size="sm" onClick={save} loading={busy} disabled={!plan.summary.scheduled}>
                <CalendarCheck className="h-4 w-4" aria-hidden="true" /> Save and notify everyone
              </Button>
            </motion.div>
          )}

          {plan?.unassigned?.length > 0 && (
            <div className="rounded-panel border border-risk/30 bg-risk-tint/60 p-4 text-sm">
              <p className="mb-1 flex items-center gap-2 font-medium text-risk">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" /> {plan.unassigned.length} group{plan.unassigned.length === 1 ? "" : "s"} couldn't be placed
              </p>
              <ul className="list-disc pl-5 text-ink-2">
                {plan.unassigned.map((u) => (
                  <li key={u.groupId}>
                    {u.groupName}: {u.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!plan && saved.length > 0 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-ink-2">Current {type.toLowerCase()} schedule: {saved.reduce((s, p) => s + p.slots.length, 0)} presentations</p>
              <Button variant="ghost" size="sm" onClick={() => setConfirmClear(true)}>
                <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove schedule
              </Button>
            </div>
          )}

          {shown.length === 0 ? (
            <Panel>
              <EmptyState icon={Presentation} title={`No ${type.toLowerCase()} schedule yet`} text="Choose the days, rooms and evaluators, then build the schedule." />
            </Panel>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
              {shown.map((p, i) => (
                <motion.section key={p.name} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="panel overflow-hidden">
                  <header className="border-b border-line bg-forest px-4 py-3 text-white">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-[16px] font-semibold text-white">{p.name}</h3>
                      <span className="inline-flex items-center gap-1 text-[13px] text-white/80">
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> {p.venue}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12.5px] text-white/70">{p.members.map((m) => m.user.name).join(", ")}</p>
                  </header>
                  <ol className="divide-y divide-line/70">
                    {p.slots.map((s, j) => {
                      const d = new Date(s.startsAt);
                      const newDay = j === 0 || format(new Date(p.slots[j - 1].startsAt), "yyyy-MM-dd") !== format(d, "yyyy-MM-dd");
                      return (
                        <li key={s.groupId || s.id}>
                          {newDay && <p className="bg-paper px-4 py-1.5 text-[12px] font-medium text-ink-2">{format(d, "EEEE, d MMMM")}</p>}
                          <div className="flex gap-3 px-4 py-2.5">
                            <span className="num w-[62px] shrink-0 text-[13.5px] font-semibold">{format(d, "h:mm a")}</span>
                            <div className="min-w-0">
                              <p className="truncate text-[14px] font-medium">{s.group.name}</p>
                              <p className="truncate text-[12.5px] text-ink-3">
                                {s.group.projectTitle}
                                {s.group.supervisor?.name && `, supervised by ${s.group.supervisor.name}`}
                              </p>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </motion.section>
              ))}
            </div>
          )}
          {!plan && saved.length > 0 && <Badge tone="ok">Saved. Groups, supervisors and evaluators see their times on "My schedule".</Badge>}
        </div>
      </div>

      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={() => clear.mutate()}
        loading={clear.isPending}
        danger
        title="Remove this schedule?"
        text="All panels and time slots for this evaluation are deleted. This isn't possible once marks have been given."
        confirmLabel="Remove schedule"
      />
    </>
  );
}
