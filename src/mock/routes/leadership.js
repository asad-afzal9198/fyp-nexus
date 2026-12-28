// Leadership pages: overview, trends, departments, at-risk projects and the archive

import { all, byId, count, fail, has, one, paginate, pick, sort } from "../db";
import { departmentsFor, healthOf, latestProposal, nameOf, overdueTasks, profileOf } from "../shared";
import { leadershipInsights } from "../ai";

// Average of a list
const average = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
// Rounds to one decimal place
const oneDecimal = (n) => Math.round(n * 10) / 10;

// Departments this person may see, or only the chosen one
function scope(user, departmentId) {
  const departments = departmentsFor(user).filter((d) => !departmentId || d.id === departmentId);
  if (!departments.length) fail(403, "This department is outside your scope");
  return departments;
}
// Ids of those departments
const idsOf = (ctx) => scope(ctx.user, ctx.query.departmentId).map((d) => d.id);
// Groups of active sessions
const activeGroups = (ids) => all("group", (g) => ids.includes(g.departmentId) && g.status !== "ARCHIVED" && byId("session", g.sessionId).status === "ACTIVE");
const withInstitute = (d) => ({ ...pick(d, "id name code"), institute: pick(byId("institute", d.instituteId), "code") });

// Counts how often each value appears, highest first
function tally(values) {
  const counts = {};
  for (const v of values) counts[v] = (counts[v] || 0) + 1;
  return Object.entries(counts).map(([name, n]) => ({ name, count: n })).sort((a, b) => b.count - a.count);
}

// Next year's number from a straight line through the past years
function forecast(points, year) {
  if (points.length < 2) return points[0]?.count ?? 0;
  const mx = average(points.map((p) => p.year)), my = average(points.map((p) => p.count));
  const slope = points.reduce((s, p) => s + (p.year - mx) * (p.count - my), 0) / (points.reduce((s, p) => s + (p.year - mx) ** 2, 0) || 1);
  return Math.max(0, Math.round(my + slope * (year - mx)));
}

// A group with its health, for the lists
const groupCard = (g) => ({ ...pick(g, "id name projectTitle status progress riskScore riskReasons lastActivityAt"), department: pick(byId("department", g.departmentId), "code"), supervisor: g.supervisorId ? { name: nameOf(g.supervisorId) } : null, overdueTasks: overdueTasks(g.id), openSuggestions: count("suggestion", (s) => s.groupId === g.id && !s.doneAt), statusColor: healthOf(g) });

// Numbers for the cards and the pipeline of the overview
function overview(ctx) {
  const departments = scope(ctx.user, ctx.query.departmentId), ids = departments.map((d) => d.id), groups = activeGroups(ids);
  const people = (role) => count("user", (u) => u.role === role && u.isActive && ids.includes(u.departmentId));
  const closed = all("group", (g) => ids.includes(g.departmentId) && byId("session", g.sessionId).status === "CLOSED");
  const finished = closed.filter((g) => ["COMPLETED", "ARCHIVED"].includes(g.status));
  const health = groups.map(healthOf);
  return {
    departments: departments.map(withInstitute),
    kpis: {
      activeProjects: groups.length, students: people("STUDENT"), supervisors: people("SUPERVISOR"), averageProgress: Math.round(average(groups.map((g) => g.progress))),
      atRisk: health.filter((c) => c === "red").length, needAttention: health.filter((c) => c === "amber").length, unallocated: groups.filter((g) => !g.supervisorId).length,
      completionRate: closed.length ? Math.round((finished.length / closed.length) * 100) : null, archivedProjects: count("archivedProject", (p) => ids.includes(p.departmentId)),
    },
    groupsByStatus: Object.fromEntries(tally(groups.map((g) => g.status)).map((r) => [r.name, r.count])),
  };
}

// Projects in each domain now, and the trend of earlier years
function domains(ctx) {
  const ids = idsOf(ctx), groups = activeGroups(ids).filter((g) => g.supervisorId), past = all("archivedProject", (p) => ids.includes(p.departmentId));
  const current = tally(groups.map((g) => (g.domain || latestProposal(g.id)?.domain || "Unclassified").trim())), usual = current.length ? groups.length / current.length : 0;
  const years = [...new Set(past.map((p) => p.year))].sort(), nextYear = (years[years.length - 1] || new Date().getFullYear()) + 1;
  return {
    // Crowded: at least 1.5 times the average. Underexplored: at most half of it.
    current: current.map((d) => ({ ...d, percent: groups.length ? Math.round((d.count / groups.length) * 100) : 0, level: d.count >= usual * 1.5 ? "crowded" : d.count <= usual * 0.5 ? "underexplored" : "balanced" })),
    totalCurrent: groups.length,
    years,
    trends: [...new Set(past.map((p) => p.domain || "Unclassified"))].map((name) => {
      const points = years.map((year) => ({ year, count: past.filter((p) => p.year === year && (p.domain || "Unclassified") === name).length }));
      const first = points[0]?.count || 0, last = points[points.length - 1]?.count || 0;
      return { name, points, changePercent: first ? Math.round(((last - first) / first) * 100) : null, forecast: { year: nextYear, count: forecast(points, nextYear) } };
    }),
  };
}

// Workload and results of each supervisor
function supervisors(ctx) {
  const ids = idsOf(ctx);
  const rows = sort(all("user", (u) => u.role === "SUPERVISOR" && u.isActive && ids.includes(u.departmentId)), "name").map((s) => {
    const groups = all("group", (g) => g.supervisorId === s.id), active = groups.filter((g) => !["COMPLETED", "ARCHIVED"].includes(g.status));
    const grades = groups.map((g) => one("archivedProject", (p) => p.groupId === g.id)?.finalGrade).filter((x) => x != null);
    return {
      id: s.id, name: s.name, department: byId("department", s.departmentId).code, designation: profileOf(s.id)?.designation, researchAreas: profileOf(s.id)?.researchAreas || [],
      currentGroups: active.length, completedGroups: groups.length - active.length, averageProgress: active.length ? Math.round(average(active.map((g) => g.progress))) : null,
      atRiskGroups: active.filter((g) => healthOf(g) === "red").length, averageGrade: grades.length ? oneDecimal(average(grades)) : null,
    };
  });
  const loads = rows.map((r) => r.currentGroups);
  return { supervisors: rows.sort((a, b) => b.currentGroups - a.currentGroups), workload: { average: oneDecimal(average(loads)), max: Math.max(0, ...loads), min: loads.length ? Math.min(...loads) : 0, withoutGroups: loads.filter((l) => !l).length } };
}

// The 20 most used technologies, now and in the archive
function technologies(ctx) {
  const ids = idsOf(ctx), groups = activeGroups(ids).map((g) => g.id);
  const proposals = all("proposal", (p) => p.status === "APPROVED" && groups.includes(p.groupId)), past = all("archivedProject", (p) => ids.includes(p.departmentId));
  const label = {};
  const top = (rows) => tally(rows.flatMap((r) => r.techStack.map((t) => { const k = t.trim().toLowerCase(); label[k] ||= t.trim(); return k; }))).slice(0, 20).map((t) => ({ ...t, name: label[t.name] }));
  return { current: top(proposals), allTime: top(past), projectsCounted: { current: proposals.length, archived: past.length } };
}

// Also used by the coordinator's archive page
export function archive(ctx) {
  const ids = idsOf(ctx), { search, domain, year } = ctx.query;
  const rows = all("archivedProject", (p) => ids.includes(p.departmentId) && (!domain || p.domain?.toLowerCase() === domain.toLowerCase()) && (!year || p.year === Number(year)) && (!search || [p.title, p.abstract, p.supervisorName].some((t) => has(t, search))));
  const page = paginate(sort(rows, "-year", "-finalGrade"), ctx.query);
  return {
    projects: page.rows.map((p) => ({
      ...pick(p, "id title abstract year batch domain techStack teamMembers supervisorName finalGrade"),
      department: pick(byId("department", p.departmentId), "code name"),
      awards: all("award", (a) => a.archivedProjectId === p.id && a.isPublished).map((a) => pick(a, "title type position")),
    })),
    pagination: page.pagination,
  };
}

export default {
  "GET /leadership/overview": overview,
  "GET /leadership/domains": domains,
  "GET /leadership/technologies": technologies,
  "GET /leadership/supervisors": supervisors,
  "GET /leadership/departments": ({ user }) => ({
    departments: scope(user).map((d) => {
      const groups = activeGroups([d.id]), past = all("archivedProject", (p) => p.departmentId === d.id), grades = past.map((p) => p.finalGrade).filter((x) => x != null);
      return {
        department: withInstitute(d), activeProjects: groups.length, averageProgress: Math.round(average(groups.map((g) => g.progress))), atRisk: groups.filter((g) => healthOf(g) === "red").length,
        unallocated: groups.filter((g) => !g.supervisorId).length, archivedProjects: past.length, averageGrade: grades.length ? oneDecimal(average(grades)) : null,
      };
    }),
  }),
  "GET /leadership/groups": (ctx) => ({ groups: sort(activeGroups(idsOf(ctx)).map(groupCard), "name") }),
  // Red and amber groups
  "GET /leadership/at-risk": (ctx) => ({
    groups: activeGroups(idsOf(ctx))
      .map(groupCard)
      .filter((g) => g.statusColor !== "green")
      .sort((a, b) => (a.statusColor === b.statusColor ? (b.riskScore ?? 0) - (a.riskScore ?? 0) || b.overdueTasks - a.overdueTasks : a.statusColor === "red" ? -1 : 1)),
  }),
  "GET /leadership/archive": archive,
  "GET /leadership/insights": (ctx) => leadershipInsights({ kpis: overview(ctx).kpis, domains: domains(ctx).current, workload: supervisors(ctx).workload }),
};
