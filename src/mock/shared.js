// Rules used by more than one part of the mock API (they mirror the backend's services)

import { all, byId, count, fail, insert, now, one, pick, sort } from "./db";

const DAY = 24 * 60 * 60 * 1000;
// Tasks that are not finished
const OPEN_TASK = ["TODO", "IN_PROGRESS"];
// Order used for sorting
export const ORDER = {
  task: ["TODO", "IN_PROGRESS", "DONE", "VERIFIED"],
  role: ["SUPER_ADMIN", "DEPT_ADMIN", "SUPERVISOR", "STUDENT", "RECTOR", "DEAN", "HOD"],
  stage: ["INTERNAL", "MID", "FINAL"],
  award: ["POSITION", "SPECIAL"],
};

// ---------------- People ----------------

export const profileOf = (userId) => one("supervisorProfile", (p) => p.userId === userId);
export const studentOf = (userId) => one("studentProfile", (p) => p.userId === userId);

// Short versions of a person, without private fields
export function studentBrief(userId, profile = "rollNumber program", fields = "id name email avatarUrl githubUsername") {
  return { ...pick(byId("user", userId), fields), studentProfile: pick(studentOf(userId), profile) };
}
export function supervisorBrief(userId, profile = "designation researchAreas") {
  return userId ? { ...pick(byId("user", userId), "id name email avatarUrl"), supervisorProfile: pick(profileOf(userId), profile) } : null;
}
export const userBrief = (userId, fields = "id name avatarUrl role") => pick(byId("user", userId), fields);
export const nameOf = (userId) => byId("user", userId)?.name ?? null;

// Members of a group, in the order they joined
export const membersOf = (groupId) => sort(all("groupMember", (m) => m.groupId === groupId), "joinedAt");
export const memberIds = (groupId) => membersOf(groupId).map((m) => m.userId);
// Coordinators of a department
export const coordinatorIds = (departmentId) => all("user", (u) => u.role === "DEPT_ADMIN" && u.departmentId === departmentId && u.isActive).map((u) => u.id);

// Sends one notification to each person
export function notify(userIds, type, title, message, link) {
  for (const userId of new Set(userIds.filter(Boolean))) insert("notification", { userId, type, title, message, link, isRead: false });
}

// ---------------- Departments, sessions, capacity ----------------

// Rules of a department
export const settingsOf = (departmentId) => one("departmentSettings", (s) => s.departmentId === departmentId);
// The session that is running now
export const activeSession = (departmentId) => one("session", (s) => s.departmentId === departmentId && s.status === "ACTIVE");

// The student's group in one session
export function studentGroup(userId, sessionId) {
  const ids = all("groupMember", (m) => m.userId === userId).map((m) => m.groupId);
  return one("group", (g) => ids.includes(g.id) && g.sessionId === sessionId);
}
// The student's newest group, also from an older session
export function latestGroup(userId) {
  const ids = all("groupMember", (m) => m.userId === userId).map((m) => m.groupId);
  return sort(all("group", (g) => ids.includes(g.id)).map((g) => ({ g, start: byId("session", g.sessionId).startDate })), "-start")[0]?.g || null;
}

// How many groups a supervisor has, and how many more are possible
export function capacity(supervisorId) {
  const max = profileOf(supervisorId)?.maxGroups ?? settingsOf(byId("user", supervisorId)?.departmentId)?.maxGroupsPerSupervisor ?? 5;
  const current = count("group", (g) => g.supervisorId === supervisorId && !["COMPLETED", "ARCHIVED"].includes(g.status));
  return { max, current, available: Math.max(0, max - current) };
}

// Departments this person may see
export function departmentsFor(user) {
  const list = sort(all("department"), "name");
  if (["SUPER_ADMIN", "RECTOR"].includes(user.role)) return list;
  if (user.role === "DEAN") return list.filter((d) => d.instituteId === user.instituteId);
  return list.filter((d) => d.id === user.departmentId);
}
// Stops the request if this department isn't the user's
export function assertDepartment(user, departmentId) {
  if (!departmentsFor(user).some((d) => d.id === departmentId)) fail(403, "You can only manage your own department");
}
// Finds a session and checks the department
export function sessionFor(user, id) {
  const session = byId("session", id) || fail(404, "Session not found");
  assertDepartment(user, session.departmentId);
  return session;
}

// ---------------- Progress and deadlines ----------------

// The proposal milestone is finished by an approved proposal, not by a file
const isProposalMilestone = (m) => /^((fyp|final|project) )*proposal( document| submission)?$/i.test(m.title.trim());
const PROPOSAL_STATE = { SUBMITTED: "SUBMITTED", APPROVED: "ACCEPTED", REVISION_REQUIRED: "REVISION_REQUESTED", REJECTED: "REVISION_REQUESTED" };
// The newest version of the proposal
export const latestProposal = (groupId, test = () => true) => sort(all("proposal", (p) => p.groupId === groupId && test(p)), "-version")[0] || null;

// A group's milestones with extensions and what has been submitted
export function milestonesOf(group) {
  const proposal = latestProposal(group.id, (p) => p.status !== "DRAFT");
  const rows = all("milestone", (m) => m.sessionId === group.sessionId).map((m) => {
    const ext = one("milestoneExtension", (e) => e.groupId === group.id && e.milestoneId === m.id);
    const file = sort(all("submission", (s) => s.groupId === group.id && s.milestoneId === m.id), "-submittedAt")[0]?.status || null;
    const fromProposal = isProposalMilestone(m) ? PROPOSAL_STATE[proposal?.status] || null : null;
    const submissionStatus = fromProposal === "ACCEPTED" ? "ACCEPTED" : file || fromProposal;
    const dueDate = ext?.dueDate || m.dueDate;
    return { ...m, dueDate, originalDueDate: ext ? m.dueDate : null, extended: !!ext, submissionStatus, isOverdue: !submissionStatus && dueDate < now() };
  });
  return sort(rows, "dueDate");
}
// The next milestone that is still ahead
export const nextDeadline = (group) => milestonesOf(group).find((m) => m.dueDate >= now()) || null;

// A task is overdue when its date has passed and it isn't finished
export const isOverdue = (t) => !!t.dueDate && t.dueDate < now() && OPEN_TASK.includes(t.status);
export const overdueTasks = (groupId) => count("task", (t) => t.groupId === groupId && isOverdue(t));

// Progress = 60% milestones (by weight) + 40% finished tasks
export function updateProgress(groupId) {
  const group = byId("group", groupId);
  const milestones = all("milestone", (m) => m.sessionId === group.sessionId);
  const approved = !!latestProposal(groupId, (p) => p.status === "APPROVED");
  const accepted = all("submission", (s) => s.groupId === groupId && s.status === "ACCEPTED").map((s) => s.milestoneId);
  const weight = (list) => list.reduce((sum, m) => sum + (m.weightage || 1), 0);
  const done = milestones.filter((m) => accepted.includes(m.id) || (approved && isProposalMilestone(m)));
  const tasks = all("task", (t) => t.groupId === groupId);
  const taskPart = tasks.length ? tasks.filter((t) => !OPEN_TASK.includes(t.status)).length / tasks.length : 0;
  group.progress = Math.round(((weight(milestones) ? weight(done) / weight(milestones) : 0) * 0.6 + taskPart * 0.4) * 100);
}
// Remembers that something happened in the group
export const touch = (groupId) => (byId("group", groupId).lastActivityAt = now());

// Red, amber or green, from the risk score or from overdue tasks and quiet days
export function healthOf(group) {
  if (typeof group.riskScore === "number") return group.riskScore >= 0.65 ? "red" : group.riskScore >= 0.35 ? "amber" : "green";
  const overdue = overdueTasks(group.id);
  const idle = (Date.now() - Date.parse(group.lastActivityAt)) / DAY;
  if (overdue > 2 || idle >= 14) return "red";
  return overdue >= 1 || idle >= 7 ? "amber" : "green";
}

// ---------------- Marks ----------------

// Highest possible marks of a rubric
export const rubricMax = (criteria) => (criteria || []).reduce((sum, c) => sum + Number(c.maxMarks || 0), 0);
export const withTotal = (r) => ({ ...r, totalMarks: rubricMax(r.criteria) });
const round = (n) => Math.round(n * 100) / 100;

// Weight of each evaluation stage
export function weightsOf(departmentId) {
  const s = settingsOf(departmentId);
  return { INTERNAL: s.internalWeight, MID: s.midWeight, FINAL: s.finalWeight };
}

// Final score and rank of every group in a session
export function sessionScores(sessionId) {
  const weights = weightsOf(byId("session", sessionId).departmentId);
  // Stages with weight 0 are not counted
  const counted = ORDER.stage.filter((t) => weights[t] > 0);
  const results = all("group", (g) => g.sessionId === sessionId).map((g) => {
    const stages = {};
    for (const type of counted) {
      const marks = all("evaluation", (e) => e.groupId === g.id && e.type === type && !e.studentId);
      if (!marks.length) continue;
      const percents = marks.map((e) => (e.totalMarks / (rubricMax(byId("rubric", e.rubricId)?.criteria) || 1)) * 100);
      stages[type] = { percent: round(percents.reduce((a, b) => a + b, 0) / percents.length), evaluators: marks.length };
    }
    const marked = Object.keys(stages);
    const total = marked.reduce((s, t) => s + weights[t], 0);
    return {
      ...pick(g, "id name projectTitle status domain"),
      supervisor: g.supervisorId ? { name: nameOf(g.supervisorId) } : null,
      members: membersOf(g.id).map((m) => ({ user: studentBrief(m.userId, "rollNumber", "id name") })),
      stages,
      // Weighted average of the stages that have marks
      finalScore: total ? round(marked.reduce((s, t) => s + stages[t].percent * weights[t], 0) / total) : null,
      complete: counted.length > 0 && marked.length === counted.length,
      rank: null,
    };
  });
  results.sort((a, b) => Number(b.complete) - Number(a.complete) || (b.finalScore ?? -1) - (a.finalScore ?? -1));
  // Only fully marked groups get a rank; equal scores share it
  results.forEach((r, i) => {
    if (r.complete) r.rank = i > 0 && results[i - 1].finalScore === r.finalScore ? results[i - 1].rank : i + 1;
  });
  return { results, weights };
}

// ---------------- Supervisor changes ----------------

// Cancels coming meetings with a supervisor who leaves the group
export function cancelMeetings(groupId, supervisorId) {
  for (const b of all("meetingBooking", (x) => x.groupId === groupId && x.supervisorId === supervisorId && x.status === "BOOKED" && x.startsAt > now())) b.status = "CANCELLED";
}
// A supervisor can't take a group they evaluate
export function assertNotEvaluator(groupId, supervisorId) {
  const panel = all("panelGroup", (p) => p.groupId === groupId).find((pg) => one("panelMember", (m) => m.panelId === pg.panelId && m.userId === supervisorId));
  if (panel) fail(409, `${nameOf(supervisorId)} evaluates this group on "${byId("evaluationPanel", panel.panelId).name}". Change that panel first, or choose another supervisor.`);
}
