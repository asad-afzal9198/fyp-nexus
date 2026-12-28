"use client";

// Office hours: weekly times in which groups can book a meeting

import clsx from "clsx";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Plus, Trash2, Clock } from "lucide-react";
import Link from "next/link";
import { api, get } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Place from "@/components/ui/Place";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState } from "@/components/ui/States";

const FIELD = "h-10 w-full min-w-0 rounded-tile border border-line-strong bg-surface text-[14px]";
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default function OfficeHoursPage() {
  const q = useQuery({ queryKey: ["supervisor", "office-hours"], queryFn: () => get("/supervisor/office-hours") });
  const bookings = useQuery({ queryKey: ["supervisor", "bookings"], queryFn: () => get("/supervisor/bookings") });
  const [rows, setRows] = useState(null);
  // Copies the saved hours into the form once
  useEffect(() => {
    if (q.data && !rows) setRows(q.data.hours.map(({ weekday, startTime, endTime, slotMinutes, location }) => ({ weekday, startTime, endTime, slotMinutes, location: location || "" })));
  }, [q.data, rows]);

  // Saves all rows together
  const save = useAction(
    () =>
      api.put("/supervisor/office-hours", {
        tzOffsetMinutes: new Date().getTimezoneOffset(),
        hours: rows.map((r) => ({ weekday: Number(r.weekday), startTime: r.startTime, endTime: r.endTime, slotMinutes: Number(r.slotMinutes), ...(r.location.trim() && { location: r.location.trim() }) })),
      }),
    { invalidate: [["supervisor"]] }
  );
  // Changes one field of one row
  const update = (i, k, v) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  if (q.isLoading || !rows) return <DashboardSkeleton />;

  return (
    <>
      <PageHeader title="Office hours" subtitle="Your groups book meetings in these windows. Times you're on a presentation panel are blocked automatically." />
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Panel title="Weekly availability">
          {rows.length === 0 && <p className="mb-4 text-sm text-ink-2">Add the times you're usually free for student meetings.</p>}
          <ul className="space-y-3">
            {/* Two lines per window: day and times, then meeting length and room. All six
                fields on one line don't fit this card, even on a wide screen. */}
            {rows.map((r, i) => (
              <li key={i} className="grid grid-cols-2 gap-2 rounded-tile border border-line p-3 sm:grid-cols-3">
                <select aria-label="Day" value={r.weekday} onChange={(e) => update(i, "weekday", e.target.value)} className={clsx(FIELD, "col-span-2 px-2 sm:col-span-1")}>
                  {DAYS.map((d, n) => (
                    <option key={d} value={n}>
                      {d}
                    </option>
                  ))}
                </select>
                <input aria-label="From" type="time" value={r.startTime} onChange={(e) => update(i, "startTime", e.target.value)} className={clsx(FIELD, "px-2")} />
                <input aria-label="To" type="time" value={r.endTime} onChange={(e) => update(i, "endTime", e.target.value)} className={clsx(FIELD, "px-2")} />
                <select aria-label="Meeting length" value={r.slotMinutes} onChange={(e) => update(i, "slotMinutes", e.target.value)} className={clsx(FIELD, "col-span-2 px-2 sm:col-span-1")}>
                  {[15, 20, 30, 45, 60].map((m) => (
                    <option key={m} value={m}>
                      {m} min
                    </option>
                  ))}
                </select>
                <div className="col-span-2 flex min-w-0 items-center gap-2">
                  <input aria-label="Room" placeholder="Room (optional)" maxLength={80} title={r.location || undefined} value={r.location} onChange={(e) => update(i, "location", e.target.value)} className={clsx(FIELD, "flex-1 px-2.5")} />
                  <button onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} className="grid h-9 w-9 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-risk-tint hover:text-risk" aria-label="Remove window">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setRows((rs) => [...rs, { weekday: 1, startTime: "14:00", endTime: "16:00", slotMinutes: 30, location: "" }])}>
              <Plus className="h-4 w-4" aria-hidden="true" /> Add a time window
            </Button>
            <Button onClick={() => save.mutate()} loading={save.isPending} disabled={rows.some((r) => r.startTime >= r.endTime)}>
              Save office hours
            </Button>
          </div>
          {rows.some((r) => r.startTime >= r.endTime) && <p className="mt-2 text-[13px] text-risk">Each window must end after it starts.</p>}
        </Panel>

        <Panel title="Upcoming meetings" className="self-start">
          {bookings.isLoading ? null : !bookings.data?.bookings.length ? (
            <EmptyState icon={Clock} title="No meetings booked" text="When a group books one of your slots, it shows up here." />
          ) : (
            <ul className="space-y-3">
              {bookings.data.bookings.map((b) => (
                <li key={b.id} className="flex gap-3 rounded-tile border border-line p-3">
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-tile bg-forest-mist text-center leading-none text-forest">
                    <span className="num text-[17px] font-semibold">{format(new Date(b.startsAt), "d")}</span>
                    <span className="text-[11px]">{format(new Date(b.startsAt), "MMM")}</span>
                  </div>
                  <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    <Link href={`/workspace/${b.group.id}/meetings`} className="font-medium hover:text-forest hover:underline">
                      {b.group.name}
                    </Link>
                    <p className="text-[13px] text-ink-2">
                      {format(new Date(b.startsAt), "EEE, h:mm a")} to {format(new Date(b.endsAt), "h:mm a")}
                    </p>
                    {b.location && <Place className="text-[13px]">{b.location}</Place>}
                    {b.agenda && <p className="mt-0.5 text-[13px] text-ink-3">{b.agenda}</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
