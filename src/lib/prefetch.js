// Loads the data of a page a little early, so it opens faster

import { get } from "./api";
import { myGroupQuery } from "./useMyGroup";
import { defaultSessionId } from "./sessions";

// Loads a page's data while the pointer is still on its link, so the page is
// ready (or nearly ready) when it opens. Keys must match the page's own useQuery
// keys; if one drifts, the page simply fetches for itself as before.
// AI requests are left out on purpose: they are slow and cost quota.

const q = (queryKey, url, params) => ({ queryKey, queryFn: () => get(url, params) });
const sessionsQuery = q(["admin", "sessions"], "/admin/sessions");

// Pages with fixed queries (each page's default filters)
const PAGES = {
  "/student/dashboard": [q(["student", "dashboard"], "/student/dashboard")],
  "/student/group": [myGroupQuery, q(["student", "invites"], "/student/invites")],
  "/student/supervisors": [myGroupQuery, q(["student", "supervisors", {}], "/student/supervisors", {})],
  "/schedule": [q(["schedule", "mine"], "/schedule/mine")],
  "/supervisor/dashboard": [q(["supervisor", "dashboard"], "/supervisor/dashboard")],
  "/supervisor/broadcast": [q(["supervisor", "dashboard"], "/supervisor/dashboard")],
  "/supervisor/requests": [q(["supervisor", "requests", "PENDING"], "/supervisor/requests", { status: "PENDING" })],
  "/supervisor/change-requests": [q(["requests", "supervisor", "PENDING"], "/supervisor/change-requests", { status: "PENDING" })],
  "/supervisor/office-hours": [q(["supervisor", "office-hours"], "/supervisor/office-hours"), q(["supervisor", "bookings"], "/supervisor/bookings")],
  "/supervisor/evaluations": [q(["supervisor", "evaluations"], "/supervisor/evaluations")],
  "/supervisor/profile": [q(["supervisor", "profile"], "/supervisor/profile")],
  "/admin/requests": [q(["requests", "admin", "PENDING"], "/admin/change-requests", { status: "PENDING" })],
  "/admin/users": [q(["admin", "users", { page: 1, limit: 20 }], "/admin/users", { page: 1, limit: 20 })],
  "/admin/sessions": [sessionsQuery],
  "/admin/organization": [q(["admin", "institutes"], "/admin/institutes")],
  "/admin/archive": [q(["admin", "archive", { page: 1, limit: 12 }], "/admin/archive", { page: 1, limit: 12 })],
  "/admin/awards": [q(["admin", "awards"], "/admin/awards"), sessionsQuery],
  "/admin/announcements": [q(["announcements"], "/announcements"), sessionsQuery],
  "/admin/knowledge": [q(["admin", "knowledge"], "/admin/knowledge")],
  "/admin/settings": [q(["departments"], "/departments")],
  "/leadership/overview": [
    q(["leadership", "overview", ""], "/leadership/overview"),
    q(["leadership", "domains", ""], "/leadership/domains"),
    q(["leadership", "departments"], "/leadership/departments"),
  ],
  "/leadership/departments": [
    q(["leadership", "departments"], "/leadership/departments"),
    q(["leadership", "supervisors"], "/leadership/supervisors"),
    q(["leadership", "technologies"], "/leadership/technologies"),
  ],
  "/leadership/groups": [q(["leadership", "groups"], "/leadership/groups")],
  "/leadership/at-risk": [q(["leadership", "at-risk"], "/leadership/at-risk")],
  "/leadership/archive": [q(["leadership", "archive", { page: 1, limit: 12 }], "/leadership/archive", { page: 1, limit: 12 })],
  "/notifications": [q(["notifications", "page", false, 1], "/notifications", { unreadOnly: false, page: 1, limit: 20 })],
  "/announcements": [q(["announcements"], "/announcements")],
  "/hall-of-fame": [q(["hall-of-fame"], "/hall-of-fame")],
};

// Coordinator pages that show one session's data
const SESSION_PAGES = {
  "/admin/dashboard": (id) => q(["admin", "dashboard", id], "/admin/dashboard", { sessionId: id }),
  "/admin/groups": (id) => q(["admin", "groups", { sessionId: id }], "/admin/groups", { sessionId: id }),
  "/admin/proposals": (id) => q(["admin", "proposals", id, "SUBMITTED"], "/admin/proposals", { sessionId: id, status: "SUBMITTED" }),
  "/admin/allocation": (id) => q(["admin", "allocation", id], "/admin/allocation", { sessionId: id }),
  "/admin/evaluation": (id) => q(["admin", "results", id], `/admin/sessions/${id}/results`),
  "/admin/schedule": (id) => q(["admin", "schedule", id, "FINAL"], `/admin/sessions/${id}/schedule`, { type: "FINAL" }),
};

// Tabs inside a project workspace (the part after /workspace/<groupId>/)
const TABS = {
  "": ["activity"],
  tasks: ["tasks"],
  submissions: ["submissions"],
  meetings: ["meetings"],
  contribution: ["contribution"],
  github: ["commits"],
  suggestions: ["suggestions"],
};
const groupQuery = (id, name) => q(["group", id, name], name === "overview" ? `/groups/${id}` : `/groups/${id}/${name}`);

// The chart library is only downloaded for pages that draw charts
const CHARTS = {
  "/leadership/overview": () => Promise.all([import("@/components/charts/DomainBars"), import("@/components/charts/TrendLines")]),
  "/leadership/departments": () => import("@/components/charts/DepartmentBars"),
};

// Loads the data of the page behind a link
export async function prefetchPage(qc, href) {
  CHARTS[href]?.().catch(() => {});

  const [, area, groupId, tab = ""] = href.split("/");
  if (area === "workspace" && groupId) {
    if (tab === "contribution") import("@/components/charts/ContributionCharts").catch(() => {});
    return Promise.all(["overview", ...(TABS[tab] || [])].map((name) => qc.prefetchQuery(groupQuery(groupId, name))));
  }

  // Student pages that depend on the group
  if (["/student/workspace", "/student/requests", "/student/proposal"].includes(href)) {
    const group = (await qc.fetchQuery(myGroupQuery).catch(() => null))?.group;
    if (!group) return;
    if (href === "/student/requests") return qc.prefetchQuery(q(["student", "requests"], "/student/requests"));
    if (!group.supervisorId) return;
    if (href === "/student/proposal") return qc.prefetchQuery(q(["student", "proposals"], "/student/proposals"));
    return prefetchPage(qc, `/workspace/${group.id}`);
  }

  if (SESSION_PAGES[href]) {
    const data = await qc.fetchQuery(sessionsQuery).catch(() => null);
    const id = defaultSessionId(data?.sessions);
    return id ? qc.prefetchQuery(SESSION_PAGES[href](id)) : undefined;
  }

  return Promise.all((PAGES[href] || []).map((query) => qc.prefetchQuery(query)));
}

// "/student/workspace" only redirects to the group's workspace, so get that page's code ready
export async function prefetchWorkspaceRoute(qc, router) {
  const group = (await qc.fetchQuery(myGroupQuery).catch(() => null))?.group;
  if (group?.supervisorId) router.prefetch(`/workspace/${group.id}`, { kind: "full" });
}

// Once, while the browser is idle after sign-in: what several pages in this role's menu wait for
export function warmUp(qc, role, router) {
  if (role === "STUDENT") prefetchWorkspaceRoute(qc, router);
  if (["SUPER_ADMIN", "DEPT_ADMIN"].includes(role)) qc.prefetchQuery(sessionsQuery);
  if (["SUPER_ADMIN", "RECTOR", "DEAN", "HOD"].includes(role)) Object.values(CHARTS).forEach((load) => load().catch(() => {}));
}
