import { formatDistanceToNowStrict, format, differenceInCalendarDays, isPast } from "date-fns";

export const fmtDate = (d) => (d ? format(new Date(d), "d MMM yyyy") : "—");
// 1 group, 2 groups
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const fmtShort = (d) => (d ? format(new Date(d), "d MMM") : "—");
export const fmtAgo = (d) => (d ? `${formatDistanceToNowStrict(new Date(d))} ago` : "—");

// Today as YYYY-MM-DD in local time, for date pickers
export const todayInput = () => format(new Date(), "yyyy-MM-dd");

// "in 4 days", "today", "2 days late"
export function dueLabel(d) {
  if (!d) return "No due date";
  const days = differenceInCalendarDays(new Date(d), new Date());
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  if (days > 1) return `Due in ${days} days`;
  return `${Math.abs(days)} day${days === -1 ? "" : "s"} late`;
}
export const isOverdue = (d) => !!d && isPast(new Date(d)) && differenceInCalendarDays(new Date(d), new Date()) < 0;

export const initials = (name = "") =>
  name.replace(/^(Dr|Mr|Ms|Mrs|Prof)\.?\s+/i, "").split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase();

export function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}
