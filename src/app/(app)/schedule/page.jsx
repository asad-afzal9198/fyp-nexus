"use client";

// My schedule: presentations, meetings and deadlines in the order of time

import clsx from "clsx";
import Link from "next/link";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { format, isToday, isTomorrow, isPast, startOfDay } from "date-fns";
import { CalendarPlus, Presentation, Users, Flag, CalendarDays } from "lucide-react";
import { get, errorMessage } from "@/lib/api";
import { downloadFile } from "@/lib/download";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Place from "@/components/ui/Place";
import Badge from "@/components/ui/Badge";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

// Icon and colour for each kind of event
const KIND = {
  presentation: { icon: Presentation, color: "bg-marigold text-ink", label: "Presentation" },
  meeting: { icon: Users, color: "bg-forest text-white", label: "Meeting" },
  deadline: { icon: Flag, color: "bg-risk-tint text-risk", label: "Deadline" },
};
const ROLE = { evaluating: "You're evaluating", supervising: "Your group", presenting: "Your group presents", attending: "With your supervisor", due: null };

// "Today", "Tomorrow" or the full date
const dayTitle = (d) => (isToday(d) ? "Today" : isTomorrow(d) ? "Tomorrow" : format(d, "EEEE, d MMMM"));

export default function SchedulePage() {
  const q = useQuery({ queryKey: ["schedule", "mine"], queryFn: () => get("/schedule/mine") });
  const [showPast, setShowPast] = useState(false);

  // Hides past events and groups the others by day
  const days = useMemo(() => {
    const today = startOfDay(new Date());
    const list = (q.data?.events || [])
      .filter((e) => showPast || new Date(e.end || e.start) >= today)
      .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
    const map = new Map();
    for (const e of list) {
      const key = format(new Date(e.start), "yyyy-MM-dd");
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(e);
    }
    return [...map.entries()];
  }, [q.data, showPast]);

  if (q.isLoading) return <DashboardSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  // Counts the coming events of each kind
  const counts = (q.data.events || []).reduce((a, e) => ({ ...a, [e.kind]: (a[e.kind] || 0) + (new Date(e.start) >= startOfDay(new Date()) ? 1 : 0) }), {});

  return (
    <>
      <PageHeader
        title="My schedule"
        subtitle="Presentations, meetings and deadlines in one place"
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={() => setShowPast((v) => !v)}>
              {showPast ? "Hide past" : "Show past"}
            </Button>
            <Button variant="outline" onClick={() => downloadFile("/calendar.ics", "fyp-calendar.ics").then(() => toast.success("Open the file to add everything to your calendar")).catch((e) => toast.error(errorMessage(e)))}>
              <CalendarPlus className="h-4 w-4" aria-hidden="true" /> Add to my calendar
            </Button>
          </>
        }
      />

      <div className="mb-6 grid grid-cols-3 gap-3 sm:max-w-2xl">
        {Object.entries(KIND).map(([k, v]) => {
          const Icon = v.icon;
          return (
            <div key={k} className="flex min-w-0 flex-col items-start gap-2 panel p-3 sm:flex-row sm:items-center sm:gap-3">
              <span className={clsx("grid h-9 w-9 shrink-0 place-items-center rounded-full", v.color)}>
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="num text-[20px] font-semibold leading-none">{counts[k] || 0}</p>
                <p className="mt-1 text-[12px] leading-snug text-ink-3">{v.label}s ahead</p>
              </div>
            </div>
          );
        })}
      </div>

      {days.length === 0 ? (
        <Panel>
          <EmptyState icon={CalendarDays} title="Nothing scheduled" text="Booked meetings, presentation times and deadlines appear here as soon as they're set." />
        </Panel>
      ) : (
        <ol className="space-y-6">
          {days.map(([key, events], di) => {
            const d = new Date(key + "T00:00:00");
            const past = isPast(d) && !isToday(d);
            return (
              <motion.li key={key} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(di, 8) * 0.04 }} className={clsx("grid grid-cols-1 gap-3 md:grid-cols-[150px_minmax(0,1fr)]", past && "opacity-60")}>
                <div className="md:pt-3">
                  <p className={clsx("font-display text-[17px] font-semibold", isToday(d) && "text-forest")}>{dayTitle(d)}</p>
                  {!isToday(d) && !isTomorrow(d) ? null : <p className="text-[13px] text-ink-3">{format(d, "d MMMM")}</p>}
                </div>
                <ul className="space-y-2.5">
                  {events.map((e) => {
                    const k = KIND[e.kind];
                    const Icon = k.icon;
                    return (
                      <li key={e.uid} className="flex gap-3 panel p-3 sm:gap-4 sm:p-4">
                        <div className="w-14 shrink-0 text-right sm:w-16">
                          {e.allDay ? <span className="text-[13px] text-ink-3">All day</span> : <span className="num text-[15px] font-semibold">{format(new Date(e.start), "h:mm a")}</span>}
                        </div>
                        <span className={clsx("grid h-9 w-9 shrink-0 place-items-center rounded-full", k.color)}>
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-medium">{e.title}</p>
                            {ROLE[e.role] && <Badge tone={e.role === "evaluating" ? "marigold" : "neutral"}>{ROLE[e.role]}</Badge>}
                          </div>
                          {e.description && <p className="mt-0.5 text-[13.5px] text-ink-2">{e.description}</p>}
                          <div className="mt-1 flex flex-wrap gap-x-4 text-[13px] text-ink-3">
                            {e.location && (
                              <Place>{e.location}</Place>
                            )}
                            {!e.allDay && e.end && <span>until {format(new Date(e.end), "h:mm a")}</span>}
                            {e.groupId && (
                              <Link href={`/workspace/${e.groupId}`} className="text-forest hover:underline">
                                Open workspace
                              </Link>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </motion.li>
            );
          })}
        </ol>
      )}
    </>
  );
}
