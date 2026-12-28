// Small functions for showing dates, names and numbers

import { formatDistanceToNowStrict, format, differenceInCalendarDays, isPast } from "date-fns";

// 27 Dec 2026
export const fmtDate = (d) => (d ? format(new Date(d), "d MMM yyyy") : "—");
// 1 group, 2 groups
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
// 27 Dec
export const fmtShort = (d) => (d ? format(new Date(d), "d MMM") : "—");
// "3 days ago"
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
// True from the day after the deadline
export const isOverdue = (d) => !!d && isPast(new Date(d)) && differenceInCalendarDays(new Date(d), new Date()) < 0;

// "Dr. Usman Tariq" becomes "UT"
export const initials = (name = "") =>
  name.replace(/^(Dr|Mr|Ms|Mrs|Prof)\.?\s+/i, "").split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase();

// Greeting for the time of day
export function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}
