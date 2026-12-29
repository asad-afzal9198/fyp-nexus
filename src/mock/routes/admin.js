// Coordinator and super admin pages

import { all, byId, count, endOfDay, fail, has, insert, now, omit, one, paginate, pick, remove, sort } from "../db";
import { ORDER, activeSession, assertDepartment, assertNotEvaluator, cancelMeetings, capacity, departmentsFor, healthOf, latestProposal, memberIds, membersOf, nameOf, notify, overdueTasks, profileOf, sessionFor, sessionScores, settingsOf, studentBrief, studentOf, touch, updateProgress, withTotal } from "../shared";
import { riskFor } from "../ai";
import { download, makeXlsx, readSheet } from "../files";
import { passwordLink } from "./account";
import { archive } from "./leadership";
import { decideChangeRequest, listChangeRequests } from "./supervisor";
import { withReport } from "./student";
import { DATASETS, flatten } from "./dataTables";
import { ROLE_LABEL } from "@/lib/roles";

// Stages that the coordinator can set by hand
const STAGES = ["IN_DEVELOPMENT", "MID_EVALUATION", "FINAL_EVALUATION", "COMPLETED"];
const LABEL = { MID: "Mid", FINAL: "Final" };
// True for the super admin
const isSuper = (user) => user.role === "SUPER_ADMIN";
// Wraps a handler, so only the super admin can use it
const superOnly = (handler) => (ctx) => (isSuper(ctx.user) ? handler(ctx) : fail(403, "You do not have permission to do this"));
// A coordinator always works in their own department; the super admin chooses one
const departmentOf = (user, id) => (isSuper(user) ? id || fail(400, "Choose a department") : user.departmentId);
// The chosen session, or the active one of the department
const pickSession = ({ user, query }) => (query.sessionId ? sessionFor(user, query.sessionId) : isSuper(user) ? fail(400, "sessionId is required") : activeSession(user.departmentId) || fail(404, "No active session. Create or activate one first."));
// Finds a group and checks that the user may manage it
function groupFor(user, id) {
  const group = byId("group", id) || fail(404, "Group not found");
  assertDepartment(user, group.departmentId);
  return group;
}
// Groups of one session
const inSession = (session) => all("group", (g) => g.sessionId === session.id);

// ---------------- People ----------------

// Which accounts each role may manage
const MANAGED = { SUPER_ADMIN: ["DEPT_ADMIN", "SUPERVISOR", "STUDENT", "RECTOR", "DEAN", "HOD"], DEPT_ADMIN: ["SUPERVISOR", "STUDENT"] };
// True if this person may manage that account
const manages = (actor, u) => isSuper(actor) || (u.departmentId === actor.departmentId && MANAGED.DEPT_ADMIN.includes(u.role));
// A user as the Users page shows it
const userView = (u) => ({
  ...pick(u, "id name email role isActive mustChangePassword githubUsername departmentId instituteId lastLoginAt createdAt"),
  department: pick(byId("department", u.departmentId), "id name code"), institute: pick(byId("institute", u.instituteId), "id name code"), supervisorProfile: profileOf(u.id), studentProfile: studentOf(u.id),
});
// Finds an account and checks that the user may manage it
function managedUser(actor, id) {
  const u = byId("user", id);
  return u && manages(actor, u) ? u : fail(404, "User not found");
}
// New password link, valid for seven days
const issue = (u) => ({ link: passwordLink(u), expiresAt: new Date(Date.now() + 7 * 864e5).toISOString(), emailed: false });
// One row for the list of password links
const account = (u) => ({ name: u.name, email: u.email, rollNumber: studentOf(u.id)?.rollNumber, role: u.role, link: passwordLink(u) });

// Makes a random password such as "Kavo-Tiru-4827": hard to guess, easy to type
function newPassword() {
  const random = (list) => {
    const limit = 256 - (256 % list.length), byte = new Uint8Array(1);
    do crypto.getRandomValues(byte); while (byte[0] >= limit); // keeps every letter equally likely
    return list[byte[0] % list.length];
  };
  const word = () => {
    const w = random("bdfghjkmnprstvz") + random("aeiou") + random("bdfghjkmnprstvz") + random("aeiou");
    return w[0].toUpperCase() + w.slice(1);
  };
  return `${word()}-${word()}-${Array.from({ length: 4 }, () => random("23456789")).join("")}`;
}
// What the coordinator sees after creating an account; this is the only time the password is shown
const newAccount = (u) => ({ name: u.name, email: u.email, rollNumber: studentOf(u.id)?.rollNumber, role: u.role, password: u.password });

// Creates an account with a new password and its student or supervisor profile
function addUser(actor, body) {
  const { role, supervisorProfile, studentProfile } = body, email = body.email.trim().toLowerCase();
  if (!MANAGED[actor.role].includes(role)) fail(403, `You cannot create ${role} accounts`);
  if (one("user", (u) => u.email === email)) fail(409, "An account with this email already exists");
  if (role === "STUDENT" && !studentProfile?.rollNumber) fail(400, "studentProfile with rollNumber is required for students");
  if (role === "STUDENT" && one("studentProfile", (s) => s.rollNumber.toLowerCase() === studentProfile.rollNumber.toLowerCase())) fail(409, "This roll number is already in use");
  const user = insert("user", {
    name: body.name.trim(), email, role, isActive: true, mustChangePassword: true, avatarUrl: null, githubUsername: body.githubUsername || null, lastLoginAt: null, updatedAt: now(), password: newPassword(),
    instituteId: role === "DEAN" ? body.instituteId || fail(400, "instituteId is required for a Dean") : null,
    departmentId: ["DEAN", "RECTOR"].includes(role) ? null : departmentOf(actor, body.departmentId),
  });
  if (role === "SUPERVISOR") insert("supervisorProfile", { userId: user.id, designation: null, researchAreas: [], bio: null, maxGroups: null, updatedAt: now(), ...supervisorProfile });
  if (role === "STUDENT") insert("studentProfile", { userId: user.id, program: null, semester: null, cgpa: null, skills: [], ...studentProfile });
  return user;
}

// Tables that show whether a person was active
const ACTIVITY = [["groupMember", "userId", "is in a group"], ["group", "supervisorId", "supervises groups"], ["supervisionRequest", "supervisorId", "has supervision requests"], ["task", "assigneeId", "has tasks"], ["task", "createdById", "created tasks"], ["submission", "submittedById", "submitted work"], ["message", "senderId", "sent chat messages"], ["evaluation", "evaluatorId", "gave marks"], ["panelMember", "userId", "is on an evaluation panel"], ["announcement", "authorId", "posted announcements"], ["suggestion", "authorId", "has given suggestions to groups"]];
// Deletes an account only if the person has no activity
function deleteUser(actor, id) {
  if (id === actor.id) fail(400, "You can't delete your own account");
  const u = managedUser(actor, id), why = ACTIVITY.filter(([table, key]) => one(table, (r) => r[key] === id)).map((a) => a[2]);
  if (why.length) fail(409, `${u.name} ${why.slice(0, 3).join(", ")}, so the account can't be deleted. Deactivate it instead.`);
  remove("user", (x) => x.id === id);
  return u;
}

// ---------------- Spreadsheets ----------------

const DEPT = ["departmentCode", "Department code *", "SE"];
// Columns of the import files: key, heading and example
const SHEETS = {
  STUDENT: [["name", "Full name *", "Ali Raza"], ["rollNumber", "Roll number *", "SE-2022-050"], ["email", "Email *", "se-2022-050@student.university.edu.pk"], ["program", "Program", "BS Software Engineering"], ["semester", "Semester", 8], ["githubUsername", "GitHub username", "aliraza-dev"]],
  SUPERVISOR: [["name", "Full name *", "Dr. Usman Tariq"], ["email", "Email *", "new.supervisor@university.edu.pk"], ["designation", "Designation", "Assistant Professor"], ["researchAreas", "Research areas (comma separated)", "IoT, Embedded Systems"], ["maxGroups", "Max groups", 5], ["githubUsername", "GitHub username", ""]],
  PROJECT: [["title", "Project title *", "IoT-based Soil Moisture Monitoring for Wheat Farms"], ["abstract", "Abstract *", "Wireless soil moisture sensors report readings from wheat fields to a web dashboard and alert farmers by SMS when irrigation is needed."], ["year", "Year *", 2024], ["batch", "Batch", "Fall 2024"], ["features", "Main features (one per line)", "Soil moisture sensor nodes; Web dashboard; SMS alerts"], ["futureWork", "Future work", "Control pumps automatically."], ["techStack", "Technologies (comma separated)", "ESP32, PHP, MySQL"], ["domain", "Domain", "IoT"], ["supervisorName", "Supervisor", "Dr. Usman Tariq"], ["teamMembers", "Team members (comma separated)", "Ali Raza, Sana Fatima"], ["finalGrade", "Final score %", 82]],
};
// The super admin also needs a department column
const sheetColumns = (kind, user) => [...SHEETS[kind], ...(isSuper(user) ? [DEPT] : [])];
// Empty Excel file with headings and one example row
const template = (kind, user) => makeXlsx([sheetColumns(kind, user).map((c) => c[1]), sheetColumns(kind, user).map((c) => c[2])], "Fill this in");
// "Full name *" becomes "fullname"
const headerKey = (h) => h.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z]/g, "");
// Splits "React, Node.js" into a list
const splitList = (v, by) => String(v || "").split(by).map((x) => x.trim()).filter(Boolean);

// Reads an uploaded sheet; each row gets a list of its errors
async function sheetRows(kind, user, file) {
  if (!file) fail(400, "Choose a file to upload");
  const rows = await readSheet(file).catch(() => fail(400, "This file can't be read. Use the template (.xlsx) or a CSV file."));
  if (!rows.length) fail(400, "The sheet has no rows to import");
  return rows.map(({ row, values }) => {
    const d = Object.fromEntries(sheetColumns(kind, user).map(([key, header]) => [key, values[headerKey(header)] ?? values[key.toLowerCase()] ?? ""])), errors = [];
    d.departmentId = isSuper(user) ? one("department", (x) => x.code === d.departmentCode?.toUpperCase())?.id : user.departmentId;
    if (!d.departmentId) errors.push("Department code is missing or unknown");
    return { row, d, errors };
  });
}
// How many rows are correct and how many are not
const summaryOf = (rows) => ({ total: rows.length, valid: rows.filter((r) => !r.errors.length).length, invalid: rows.filter((r) => r.errors.length).length });

// ---------------- Panels and the presentation timetable ----------------

// A panel with its members and groups
const panelView = (p) => ({
  ...p,
  members: all("panelMember", (m) => m.panelId === p.id).map((m) => ({ ...m, user: pick(byId("user", m.userId), "id name email") })),
  groups: all("panelGroup", (g) => g.panelId === p.id).map((g) => ({ ...g, group: pick(byId("group", g.groupId), "id name projectTitle supervisorId") })),
});
// Saves the people of a panel; supervisors can't evaluate their own groups
function setPanelPeople(panelId, memberIdList, groupIds) {
  const clash = groupIds.map((id) => byId("group", id)).filter((g) => memberIdList.includes(g.supervisorId));
  if (clash.length) fail(400, `Conflict of interest: ${clash.map((g) => `${nameOf(g.supervisorId)} supervises ${g.name}`).join("; ")}. Supervisors can't evaluate their own groups.`);
  // Without a panel id it only checks for conflicts
  if (!panelId) return;
  remove("panelMember", (m) => m.panelId === panelId);
  remove("panelGroup", (g) => g.panelId === panelId);
  new Set(memberIdList).forEach((userId) => insert("panelMember", { panelId, userId }));
  new Set(groupIds).forEach((groupId) => insert("panelGroup", { panelId, groupId }));
}

// Builds the timetable: makes panels, gives each one groups, then sets the times
function buildPlan(session, input) {
  const { type, days, startTime, endTime, slotMinutes, breakMinutes, rooms, evaluatorIds, evaluatorsPerPanel, tzOffsetMinutes } = input;
  // "09:30" becomes 570 minutes
  const minutes = (t) => t.split(":").reduce((h, m) => Number(h) * 60 + Number(m)), length = minutes(endTime) - minutes(startTime);
  if (length < slotMinutes) fail(400, "The day is shorter than one presentation slot");
  const slotsPerDay = Math.floor((length + breakMinutes) / (slotMinutes + breakMinutes));
  const evaluators = sort(evaluatorIds.map((id) => pick(byId("user", id), "id name")), "name");
  // One panel per room, if there are enough evaluators
  const panelCount = Math.min(rooms.length, Math.floor(evaluators.length / evaluatorsPerPanel));
  if (panelCount < 1) fail(400, `You need at least ${evaluatorsPerPanel} evaluators for one panel`);
  const panels = Array.from({ length: panelCount }, (_, i) => ({ name: `Panel ${String.fromCharCode(65 + i)}`, room: rooms[i], members: [], groups: [], slots: [] }));
  evaluators.forEach((e, i) => panels[i % panelCount].members.push(e));
  const groups = sort(inSession(session).filter((g) => g.supervisorId && g.status !== "ARCHIVED" && latestProposal(g.id, (p) => p.status === "APPROVED")), "name");
  const unassigned = [], roomFor = days.length * slotsPerDay, judging = (g) => evaluatorIds.includes(g.supervisorId);
  // Groups whose supervisor is also an evaluator have fewer choices, so they are placed first
  for (const g of [...groups].sort((a, b) => Number(judging(b)) - Number(judging(a)))) {
    const fair = panels.filter((p) => !p.members.some((m) => m.id === g.supervisorId)), free = fair.filter((p) => p.groups.length < roomFor).sort((a, b) => a.groups.length - b.groups.length);
    if (free.length) free[0].groups.push(g);
    else unassigned.push({ groupId: g.id, groupName: g.name, reason: fair.length ? "No free slot left. Add a day, a room or shorter slots." : "Its supervisor is on every panel" });
  }
  for (const p of panels) {
    p.slots = sort(p.groups, "name").map((g, i) => {
      const start = Date.parse(`${days[Math.floor(i / slotsPerDay)]}T${startTime}:00Z`) + (tzOffsetMinutes + (i % slotsPerDay) * (slotMinutes + breakMinutes)) * 60000;
      return { groupId: g.id, groupName: g.name, projectTitle: g.projectTitle, supervisorName: nameOf(g.supervisorId), startsAt: new Date(start).toISOString(), endsAt: new Date(start + slotMinutes * 60000).toISOString() };
    });
    delete p.groups;
  }
  return { type, panels, unassigned, summary: { groups: groups.length, scheduled: groups.length - unassigned.length, panels: panelCount, slotsPerDay, capacity: roomFor * panelCount } };
}
// True if marks were already given in this stage
const hasMarks = (session, type) => one("evaluation", (e) => e.type === type && byId("group", e.groupId).sessionId === session.id);

// ---------------- Archive ----------------

// Copies a group with an approved proposal to the archive; returns the reason if it can't
function archiveGroup(group, scores) {
  if (one("archivedProject", (p) => p.groupId === group.id)) return "already archived";
  const p = latestProposal(group.id, (x) => x.status === "APPROVED"), session = byId("session", group.sessionId), score = scores.find((s) => s.id === group.id);
  if (!p) return "no approved proposal";
  insert("archivedProject", { groupId: group.id, departmentId: group.departmentId, year: new Date(session.endDate).getFullYear(), batch: session.name, ...pick(p, "title abstract features techStack"), futureWork: null, domain: p.domain || group.domain, supervisorName: nameOf(group.supervisorId), teamMembers: memberIds(group.id).map(nameOf), finalGrade: score?.complete ? score.finalScore : null, archivedAt: now() });
  group.status = "ARCHIVED";
  return null;
}
// Finds an archived project and checks the department
function projectFor(user, id) {
  const p = byId("archivedProject", id) || fail(404, "Project not found");
  assertDepartment(user, p.departmentId);
  return p;
}
// A deadline lasts until the end of the day
const milestoneFields = (b) => ({ ...b, ...(b.dueDate && { dueDate: endOfDay(b.dueDate) }) });
// A milestone must be inside the session
function checkMilestoneDate(m, session) {
  if (m.dueDate && (m.dueDate < session.startDate || m.dueDate > session.endDate)) fail(400, "Milestone due date must fall within the session dates");
}
// A department can have only one active session
function oneActive(departmentId, exceptId) {
  const other = one("session", (s) => s.departmentId === departmentId && s.status === "ACTIVE" && s.id !== exceptId);
  if (other) fail(409, `"${other.name}" is already active. Close it before activating another session.`);
}

export default {
  // ---------------- Dashboard, groups, allocation ----------------

  // Numbers for the coordinator's dashboard
  "GET /admin/dashboard": (ctx) => {
    const session = pickSession(ctx), groups = inSession(session), health = groups.map(healthOf), byStatus = {};
    groups.forEach((g) => (byStatus[g.status] = (byStatus[g.status] || 0) + 1));
    const people = (role) => all("user", (u) => u.role === role && u.isActive && u.departmentId === session.departmentId);
    const total = people("STUDENT").length, inGroups = groups.reduce((s, g) => s + memberIds(g.id).length, 0);
    return {
      session,
      groups: {
        total: groups.length, byStatus, unallocated: groups.filter((g) => !g.supervisorId || (!byId("user", g.supervisorId).isActive && !["COMPLETED", "ARCHIVED"].includes(g.status))).length,
        atRisk: health.filter((c) => c === "red").length, needAttention: health.filter((c) => c === "amber").length, averageProgress: groups.length ? Math.round(groups.reduce((s, g) => s + g.progress, 0) / groups.length) : 0,
      },
      students: { total, inGroups, withoutGroup: Math.max(0, total - inGroups) },
      proposalsAwaitingApproval: groups.filter((g) => all("proposal", (p) => p.groupId === g.id).some((p) => p.status === "SUBMITTED" && p.supervisorApproved)).length,
      allocationDeadlinePassed: session.allocationDeadline < now(),
      supervisorLoads: people("SUPERVISOR").map((s) => ({ ...pick(s, "id name"), ...capacity(s.id) })).sort((a, b) => b.current - a.current),
    };
  },
  // Calculates the sample risk score of all active groups again
  "POST /admin/risk/refresh": ({ user }) => {
    const counts = { high: 0, medium: 0, low: 0 };
    const groups = all("group", (g) => (isSuper(user) || g.departmentId === user.departmentId) && !["ARCHIVED", "COMPLETED"].includes(g.status) && byId("session", g.sessionId).status === "ACTIVE");
    for (const g of groups) {
      const { score, reasons } = riskFor(g, overdueTasks(g.id), (Date.now() - Date.parse(g.lastActivityAt)) / 864e5);
      Object.assign(g, { riskScore: score, riskReasons: reasons, riskUpdatedAt: now() });
      counts[score >= 0.65 ? "high" : score >= 0.35 ? "medium" : "low"]++;
    }
    return { scored: groups.length, counts, model: "demo" };
  },
  // Groups of a session, with search and stage filter
  "GET /admin/groups": (ctx) => {
    const session = pickSession(ctx), { status, search } = ctx.query;
    const groups = sort(inSession(session).filter((g) => (!status || g.status === status) && (!search || has(g.name, search) || has(g.projectTitle, search))), "name");
    return {
      session: pick(session, "id name"),
      groups: groups.map((g) => ({
        ...pick(g, "id name projectTitle status progress riskScore lastActivityAt supervisorId"), supervisor: pick(byId("user", g.supervisorId), "id name"),
        members: membersOf(g.id).map((m) => ({ isLeader: m.isLeader, user: pick(byId("user", m.userId), "id name") })), overdueTasks: overdueTasks(g.id), statusColor: healthOf(g),
      })),
    };
  },
  // Changes the stage of one group
  "PATCH /admin/groups/:id/status": ({ user, params, body }) => {
    const group = groupFor(user, params.id);
    if (!STAGES.includes(body.status)) fail(400, `Status must be one of: ${STAGES.join(", ")}`);
    if (group.status === "ARCHIVED") fail(409, "This project is archived, so its stage can't be changed");
    if (!latestProposal(group.id, (p) => p.status === "APPROVED")) fail(400, "The group's proposal must be approved first");
    group.status = body.status;
    return { group };
  },
  // Changes the stage of all approved groups
  "POST /admin/sessions/:id/advance-groups": ({ user, params, body }) => {
    const groups = inSession(sessionFor(user, params.id)).filter((g) => STAGES.includes(g.status) && latestProposal(g.id, (p) => p.status === "APPROVED"));
    groups.forEach((g) => (g.status = body.status));
    return { message: `${groups.length} groups moved to ${body.status}` };
  },
  // Groups without a supervisor, and the open slots of each supervisor
  "GET /admin/allocation": (ctx) => {
    const session = pickSession(ctx);
    const waiting = sort(inSession(session).filter((g) => !g.supervisorId || (!byId("user", g.supervisorId).isActive && !["COMPLETED", "ARCHIVED"].includes(g.status))), "createdAt");
    return {
      session: pick(session, "id name allocationDeadline"),
      deadlinePassed: session.allocationDeadline < now(),
      unallocatedGroups: waiting.map((g) => {
        const requests = all("supervisionRequest", (r) => r.groupId === g.id && ["PENDING", "REJECTED"].includes(r.status)).map((r) => ({ ...pick(r, "status projectIdea"), supervisor: { name: nameOf(r.supervisorId) } }));
        return { ...g, supervisor: pick(byId("user", g.supervisorId), "id name"), members: membersOf(g.id).map((m) => ({ ...m, user: studentBrief(m.userId, "rollNumber", "id name") })), requests, pendingRequests: requests.filter((r) => r.status === "PENDING").length, rejections: requests.filter((r) => r.status === "REJECTED").length };
      }),
      supervisors: sort(all("user", (u) => u.role === "SUPERVISOR" && u.isActive && u.departmentId === session.departmentId), "name").map((s) => ({ ...pick(s, "id name"), supervisorProfile: pick(profileOf(s.id), "researchAreas designation"), capacity: capacity(s.id) })),
    };
  },
  // Gives a group a supervisor and closes its open requests
  "POST /admin/groups/:id/assign-supervisor": ({ user, params, body }) => {
    const group = groupFor(user, params.id), { supervisorId } = body, cap = capacity(supervisorId), old = group.supervisorId;
    if (old === supervisorId) fail(400, "This supervisor is already assigned");
    if (!cap.available && !body.force) fail(409, `${nameOf(supervisorId)} is at full capacity (${cap.current}/${cap.max}). Send "force": true to assign anyway.`);
    assertNotEvaluator(group.id, supervisorId);
    Object.assign(group, { supervisorId, supervisorAssignedAt: now(), status: ["FORMING", "SEEKING_SUPERVISOR"].includes(group.status) ? "SUPERVISOR_ASSIGNED" : group.status });
    touch(group.id);
    all("supervisionRequest", (r) => r.groupId === group.id && r.status === "PENDING").forEach((r) => Object.assign(r, { status: "CANCELLED", respondedAt: now() }));
    if (old) cancelMeetings(group.id, old);
    notify(memberIds(group.id), "REQUEST_ACCEPTED", old ? "Supervisor changed" : "Supervisor assigned", `The FYP coordinator assigned ${nameOf(supervisorId)} as your supervisor.`, `/workspace/${group.id}`);
    notify([supervisorId], "SYSTEM", "New group assigned", `The FYP coordinator assigned "${group.name}" to you`, `/workspace/${group.id}`);
    return { message: `${nameOf(supervisorId)} assigned to "${group.name}"` };
  },
  "GET /admin/change-requests": listChangeRequests,
  "POST /admin/change-requests/:id/decide": decideChangeRequest,

  // ---------------- Proposals ----------------

  // Latest proposals with the chosen status; endorsed ones come first
  "GET /admin/proposals": (ctx) => {
    const session = pickSession(ctx), status = ctx.query.status || "SUBMITTED";
    const rows = inSession(session).map((g) => latestProposal(g.id, (p) => p.status === status)).filter(Boolean);
    return {
      proposals: sort(rows, (p) => (p.supervisorApproved ? 0 : 1), "submittedAt").map((p) => {
        const g = byId("group", p.groupId);
        return { ...withReport(p), group: { ...pick(g, "id name"), supervisor: pick(byId("user", g.supervisorId), "id name"), members: membersOf(g.id).map((m) => ({ user: studentBrief(m.userId, "rollNumber", "name") })) } };
      }),
    };
  },
  // Final decision; approval needs the supervisor's endorsement first
  "POST /admin/proposals/:id/decision": ({ user, params, body }) => {
    const p = byId("proposal", params.id) || fail(404, "Proposal not found"), group = groupFor(user, p.groupId), { decision, comment } = body;
    if (p.status !== "SUBMITTED") fail(400, `This proposal is ${p.status.toLowerCase()}, not awaiting a decision`);
    if (decision === "APPROVE" && !p.supervisorApproved) fail(400, "The supervisor must endorse this proposal before it can be approved");
    Object.assign(p, { status: { APPROVE: "APPROVED", REQUEST_REVISION: "REVISION_REQUIRED", REJECT: "REJECTED" }[decision], adminComment: comment || null });
    group.status = decision === "APPROVE" ? "IN_DEVELOPMENT" : "REVISION_REQUIRED";
    // The approved title becomes the title of the group
    if (decision === "APPROVE") Object.assign(group, { projectTitle: p.title, domain: p.domain });
    touch(group.id);
    updateProgress(group.id);
    const [title, text] = { APPROVE: ["Proposal approved", "Your proposal has been approved. You can start development."], REQUEST_REVISION: ["Proposal needs revision", comment || "The coordinator requested changes to your proposal."], REJECT: ["Proposal rejected", `${comment || "Your proposal was not approved."} Please create a new proposal with your supervisor.`] }[decision];
    notify([...memberIds(group.id), group.supervisorId], "PROPOSAL_STATUS", title, `${p.title}: ${text}`, "/student/proposal");
    return { message: title };
  },

  // ---------------- People ----------------

  // List of users with search and filters
  "GET /admin/users": ({ user, query }) => {
    const { role, departmentId, search, isActive } = query;
    const rows = all("user", (u) =>
      manages(user, u) && (!role || u.role === role) && (!departmentId || u.departmentId === departmentId) && (!isActive || u.isActive === (isActive === "true")) &&
      (query.neverSignedIn !== "true" || !u.lastLoginAt) && (query.noPassword !== "true" || u.mustChangePassword) && (!search || [u.name, u.email, studentOf(u.id)?.rollNumber].some((t) => has(t, search))));
    const page = paginate(sort(rows, (u) => ORDER.role.indexOf(u.role), "name"), query);
    return { users: page.rows.map(userView), pagination: page.pagination };
  },
  // New account together with its generated password
  "POST /admin/users": ({ user, body }) => {
    const u = addUser(user, body);
    return { user: userView(u), password: u.password };
  },
  // Activates or deactivates an account
  "PATCH /admin/users/:id/status": ({ user, params, body }) => {
    if (params.id === user.id) fail(400, "You cannot deactivate your own account");
    const u = managedUser(user, params.id);
    u.isActive = body.isActive;
    const groups = u.isActive ? 0 : count("group", (g) => g.supervisorId === u.id && !["COMPLETED", "ARCHIVED"].includes(g.status));
    return { user: userView(u), groupsWithoutSupervisor: groups, message: u.isActive ? "Account activated" : `Account deactivated${groups ? `. ${groups} group${groups === 1 ? " needs" : "s need"} a new supervisor: see Allocation.` : ""}` };
  },
  "POST /admin/users/:id/password-link": ({ user, params }) => {
    const u = managedUser(user, params.id);
    if (!u.isActive) fail(400, "Activate this account first");
    return issue(u);
  },
  // Password links for many people
  "POST /admin/users/password-links": ({ user, body }) => {
    const chosen = all("user", (u) => (body.waiting ? u.mustChangePassword && u.isActive : body.userIds.includes(u.id) && u.id !== user.id) && manages(user, u)), active = chosen.filter((u) => u.isActive);
    return { accounts: active.map(account), skipped: chosen.length - active.length, emailing: false };
  },
  "DELETE /admin/users/:id": ({ user, params }) => ({ message: `${deleteUser(user, params.id).name}'s account was deleted` }),
  // Deletes many accounts and keeps the ones with activity
  "POST /admin/users/delete": ({ user, body }) => {
    const kept = [];
    let deleted = 0;
    for (const id of new Set(body.userIds)) {
      try {
        deleteUser(user, id);
        deleted++;
      } catch (err) {
        kept.push({ id, reason: err.message });
      }
    }
    return { deleted, kept };
  },
  "GET /admin/users/import-template": ({ user, query }) => download(template(query.role === "SUPERVISOR" ? "SUPERVISOR" : "STUDENT", user), "template.xlsx"),
  // Import of users: checks every row first, then creates the correct ones
  "POST /admin/users/import": async ({ user, body, file }) => {
    const role = body.role === "SUPERVISOR" ? "SUPERVISOR" : "STUDENT", rows = await sheetRows(role, user, file), seen = new Set();
    for (const { d, errors } of rows) {
      d.email = d.email.toLowerCase();
      if (d.name.length < 2) errors.push("Name is missing");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) errors.push(d.email ? "Email looks invalid" : "Email is missing");
      else if (one("user", (u) => u.email === d.email)) errors.push("Email already has an account");
      else if (seen.has(d.email)) errors.push("Email appears twice in this file");
      seen.add(d.email);
      if (role === "STUDENT") {
        d.rollNumber = d.rollNumber.toUpperCase();
        if (d.rollNumber.length < 3) errors.push("Roll number is missing");
        else if (one("studentProfile", (s) => s.rollNumber.toUpperCase() === d.rollNumber)) errors.push("Roll number already has an account");
        else if (seen.has(d.rollNumber)) errors.push("Roll number appears twice in this file");
        seen.add(d.rollNumber);
      }
    }
    if (body.dryRun !== "false") return { dryRun: true, rows: rows.map(({ row, d, errors }) => ({ row, name: d.name, email: d.email, rollNumber: d.rollNumber, errors })), summary: summaryOf(rows) };
    const created = rows.filter((r) => !r.errors.length).map(({ d }) =>
      newAccount(addUser(user, {
        name: d.name, email: d.email, role, departmentId: d.departmentId, githubUsername: d.githubUsername,
        ...(role === "STUDENT" ? { studentProfile: { rollNumber: d.rollNumber, program: d.program || null, semester: Number(d.semester) || null } } : { supervisorProfile: { designation: d.designation || null, researchAreas: splitList(d.researchAreas, ","), maxGroups: Number(d.maxGroups) || null } }),
      })));
    const failed = rows.filter((r) => r.errors.length).map(({ row, d, errors }) => ({ row, name: d.name, errors }));
    return { dryRun: false, emailing: false, created, failed, summary: { total: rows.length, created: created.length, failed: failed.length } };
  },
  // Passwords of new accounts, or password links, as an Excel file
  "POST /admin/users/links-sheet": ({ body }) => {
    const kind = body.accounts[0]?.password ? "Password" : "Password link";
    const rows = body.accounts.map((a) => [a.name, a.email, a.rollNumber, a.role, a.password || a.link]);
    return download(makeXlsx([["Name", "Email", "Roll number", "Role", kind], ...rows], `${kind}s`), `${kind.toLowerCase().replace(" ", "-")}s-${now().slice(0, 10)}.xlsx`);
  },
  // List of people as an Excel file. A coordinator gets only their own department's students and supervisors.
  "GET /admin/users/export": ({ user, query }) => {
    const { role, departmentId, sessionId } = query;
    const inSessionGroups = sessionId && inSession(sessionFor(user, sessionId)).flatMap((g) => [g.supervisorId, ...memberIds(g.id)]);
    const users = all("user", (u) =>
      manages(user, u) && (!role || u.role === role) && (!departmentId || u.departmentId === departmentId) && (!inSessionGroups || inSessionGroups.includes(u.id)));
    if (!users.length) fail(404, "Nobody matches these choices, so there is nothing to export");
    const rows = sort(users, (u) => ORDER.role.indexOf(u.role), "name").map((u) => [
      u.name, u.email, ROLE_LABEL[u.role], byId("department", u.departmentId)?.code, studentOf(u.id)?.rollNumber || profileOf(u.id)?.designation,
      u.isActive ? "Active" : "Deactivated", u.createdAt?.slice(0, 10), u.lastLoginAt?.slice(0, 10) || "Never",
    ]);
    const code = byId("department", departmentId || (isSuper(user) ? null : user.departmentId))?.code;
    const who = role ? `${ROLE_LABEL[role].toLowerCase().replace(/ /g, "-")}s` : "all-users";
    return download(makeXlsx([["Name", "Email", "Role", "Department", "Roll no. / designation", "Status", "Created", "Last sign-in"], ...rows], "Users"), `${[who, code, now().slice(0, 10)].filter(Boolean).join("-")}.xlsx`);
  },

  // ---------------- Sessions and milestones ----------------

  // Sessions this user may see
  "GET /admin/sessions": ({ user, query }) => ({
    sessions: sort(all("session", (s) => (isSuper(user) ? !query.departmentId || s.departmentId === query.departmentId : s.departmentId === user.departmentId) && (!query.status || s.status === query.status)), "-startDate").map((s) => ({
      ...s, department: pick(byId("department", s.departmentId), "id name code"), _count: { groups: inSession(s).length, milestones: count("milestone", (m) => m.sessionId === s.id) },
    })),
  }),
  "GET /admin/sessions/:id": ({ user, params }) => {
    const s = sessionFor(user, params.id), milestones = sort(all("milestone", (m) => m.sessionId === s.id), "order");
    return { session: { ...s, department: pick(byId("department", s.departmentId), "id name code"), milestones, _count: { groups: inSession(s).length } }, totalWeightage: milestones.reduce((sum, m) => sum + (m.weightage || 0), 0) };
  },
  // New session with its milestones
  "POST /admin/sessions": ({ user, body }) => {
    const { milestones = [], ...data } = body;
    const row = { status: "UPCOMING", resultsPublished: false, ...data, departmentId: departmentOf(user, body.departmentId), startDate: new Date(data.startDate).toISOString(), endDate: endOfDay(data.endDate), allocationDeadline: endOfDay(data.allocationDeadline) };
    if (row.endDate <= row.startDate) fail(400, "End date must be after start date");
    if (row.allocationDeadline < row.startDate || row.allocationDeadline > row.endDate) fail(400, "Allocation deadline must be between the start and end dates");
    const list = milestones.map((m) => ({ description: null, weightage: null, ...milestoneFields(m) }));
    list.forEach((m) => checkMilestoneDate(m, row));
    if (row.status === "ACTIVE") oneActive(row.departmentId);
    const session = insert("session", row);
    list.forEach((m) => insert("milestone", { ...m, sessionId: session.id }));
    return { session };
  },
  // Changes a session; only one can be active
  "PATCH /admin/sessions/:id": ({ user, params, body }) => {
    const session = sessionFor(user, params.id);
    if (body.status === "ACTIVE") oneActive(session.departmentId, session.id);
    return { session: Object.assign(session, body) };
  },
  "POST /admin/sessions/:id/milestones": ({ user, params, body }) => {
    const session = sessionFor(user, params.id), data = milestoneFields(body);
    checkMilestoneDate(data, session);
    return { milestone: insert("milestone", { description: null, weightage: null, ...data, sessionId: session.id }) };
  },
  "PATCH /admin/milestones/:id": ({ user, params, body }) => {
    const m = byId("milestone", params.id) || fail(404, "Milestone not found"), data = milestoneFields(body);
    checkMilestoneDate(data, sessionFor(user, m.sessionId));
    return { milestone: Object.assign(m, data) };
  },
  // Deletes a milestone that nobody has used yet
  "DELETE /admin/milestones/:id": ({ user, params }) => {
    const m = byId("milestone", params.id) || fail(404, "Milestone not found");
    sessionFor(user, m.sessionId);
    if (one("task", (t) => t.milestoneId === m.id) || one("submission", (s) => s.milestoneId === m.id)) fail(409, "This milestone already has tasks or submissions, so it can't be deleted. Edit it instead.");
    remove("milestone", (x) => x.id === m.id);
    remove("milestoneExtension", (x) => x.milestoneId === m.id);
    remove("changeRequest", (x) => x.milestoneId === m.id);
    return { message: "Milestone deleted" };
  },

  // ---------------- Marks, panels, schedule ----------------

  "GET /admin/rubrics": ({ user }) => ({
    rubrics: sort(all("rubric", (r) => isSuper(user) || r.departmentId === user.departmentId), (r) => ORDER.stage.indexOf(r.type), "-createdAt").map((r) => ({ ...withTotal(r), _count: { evaluations: count("evaluation", (e) => e.rubricId === r.id) } })),
  }),
  "POST /admin/rubrics": ({ user, body }) => ({ rubric: withTotal(insert("rubric", { name: body.name, type: body.type, criteria: body.criteria, departmentId: departmentOf(user, body.departmentId) })) }),
  // Deletes a rubric that nobody has used yet
  "DELETE /admin/rubrics/:id": ({ params }) => {
    if (one("evaluation", (e) => e.rubricId === params.id)) fail(409, "This rubric has been used for marking and can't be deleted");
    if (!remove("rubric", (r) => r.id === params.id)) fail(404, "Rubric not found");
    return { message: "Rubric deleted" };
  },
  "GET /admin/sessions/:id/panels": ({ user, params }) => {
    const session = sessionFor(user, params.id);
    return { panels: sort(all("evaluationPanel", (p) => p.sessionId === session.id), (p) => ORDER.stage.indexOf(p.type), "scheduledAt").map(panelView) };
  },
  // New panel; checks for conflicts before it is saved
  "POST /admin/panels": ({ user, body }) => {
    const { memberIds: people, groupIds, ...data } = body;
    sessionFor(user, body.sessionId);
    setPanelPeople(null, people, groupIds);
    const panel = insert("evaluationPanel", { venue: null, ...data, scheduledAt: data.scheduledAt ? new Date(data.scheduledAt).toISOString() : null });
    setPanelPeople(panel.id, people, groupIds);
    notify(people, "SYSTEM", "Added to evaluation panel", `You are on "${panel.name}" (${panel.type} evaluation)`, "/supervisor/evaluations");
    return { panel: panelView(panel) };
  },
  // Changes a panel; checks for conflicts before it is saved
  "PATCH /admin/panels/:id": ({ params, body }) => {
    const panel = byId("evaluationPanel", params.id) || fail(404, "Panel not found"), { memberIds: people, groupIds, ...data } = body, before = panelView(panel);
    const nextPeople = people || before.members.map((m) => m.userId), nextGroups = groupIds || before.groups.map((g) => g.groupId);
    setPanelPeople(null, nextPeople, nextGroups);
    if (data.scheduledAt) data.scheduledAt = new Date(data.scheduledAt).toISOString();
    Object.assign(panel, data);
    setPanelPeople(panel.id, nextPeople, nextGroups);
    return { panel: panelView(panel) };
  },
  "DELETE /admin/panels/:id": ({ params }) => {
    if (!remove("evaluationPanel", (p) => p.id === params.id)) fail(404, "Panel not found");
    return { message: "Panel deleted" };
  },
  // Scores and ranking of a session
  "GET /admin/sessions/:id/results": ({ user, params }) => {
    const session = sessionFor(user, params.id), { results, weights } = sessionScores(session.id);
    return { session: pick(session, "id name resultsPublished"), weights, results, summary: { groups: results.length, fullyMarked: results.filter((r) => r.complete).length, notMarked: results.filter((r) => r.finalScore === null).length } };
  },
  // Publishes the results or hides them again
  "POST /admin/sessions/:id/results/publish": ({ user, params, body }) => {
    const session = sessionFor(user, params.id);
    session.resultsPublished = body.publish !== false;
    if (session.resultsPublished) notify(inSession(session).flatMap((g) => memberIds(g.id)), "RESULT_PUBLISHED", "Results published", `FYP results for ${session.name} are now available`, "/student/results");
    return { message: session.resultsPublished ? "Results published" : "Results hidden again", resultsPublished: session.resultsPublished };
  },
  // Saved timetable of the mid or final presentations
  "GET /admin/sessions/:id/schedule": ({ user, params, query }) => {
    const session = sessionFor(user, params.id), type = query.type === "MID" ? "MID" : "FINAL";
    return {
      type,
      panels: sort(all("evaluationPanel", (p) => p.sessionId === session.id && p.type === type), "name").map((p) => ({
        ...p, members: all("panelMember", (m) => m.panelId === p.id).map((m) => ({ ...m, user: pick(byId("user", m.userId), "id name") })),
        slots: sort(all("presentationSlot", (s) => s.panelId === p.id), "startsAt").map((s) => { const g = byId("group", s.groupId); return { ...s, group: { ...pick(g, "id name projectTitle"), supervisor: { name: nameOf(g.supervisorId) } } }; }),
      })),
    };
  },
  // Shows a timetable without saving it
  "POST /admin/sessions/:id/schedule/preview": ({ user, params, body }) => buildPlan(sessionFor(user, params.id), body),
  // Saves the timetable and notifies students, supervisors and evaluators
  "POST /admin/sessions/:id/schedule": ({ user, params, body }) => {
    const session = sessionFor(user, params.id), plan = buildPlan(session, body), old = (p) => p.sessionId === session.id && p.type === plan.type;
    if (!plan.summary.scheduled) fail(400, "No group could be scheduled with these settings");
    if (one("evaluationPanel", old) && !body.replace) fail(409, `A ${plan.type.toLowerCase()} schedule already exists. Choose "replace" to rebuild it.`);
    if (one("evaluationPanel", old) && hasMarks(session, plan.type)) fail(409, `Marks have already been given for ${plan.type.toLowerCase()} evaluations, so the schedule can't be replaced. Edit panels individually instead.`);
    remove("evaluationPanel", old);
    const used = plan.panels.filter((p) => p.slots.length);
    for (const p of used) {
      const panel = insert("evaluationPanel", { sessionId: session.id, name: p.name, type: plan.type, venue: p.room, scheduledAt: p.slots[0].startsAt });
      setPanelPeople(panel.id, p.members.map((m) => m.id), p.slots.map((s) => s.groupId));
      p.slots.forEach((s) => {
        insert("presentationSlot", { panelId: panel.id, ...pick(s, "groupId startsAt endsAt") });
        notify([...memberIds(s.groupId), byId("group", s.groupId).supervisorId], "PRESENTATION_SCHEDULED", `${LABEL[plan.type]} presentation scheduled`, `${s.groupName}: ${p.room} (${p.name})`, "/schedule");
      });
      notify(p.members.map((m) => m.id), "PRESENTATION_SCHEDULED", `You're evaluating on ${p.name}`, `${LABEL[plan.type]} presentations in ${p.room}: ${p.slots.length} groups`, "/schedule");
    }
    return { message: `${plan.summary.scheduled} presentations scheduled across ${used.length} panels`, unassigned: plan.unassigned };
  },
  // Removes the timetable, if no marks were given
  "DELETE /admin/sessions/:id/schedule": ({ user, params, query }) => {
    const session = sessionFor(user, params.id), type = query.type === "MID" ? "MID" : "FINAL";
    if (hasMarks(session, type)) fail(409, "Marks have already been given, so this schedule can't be removed");
    return { message: `Removed ${remove("evaluationPanel", (p) => p.sessionId === session.id && p.type === type)} panels and their time slots` };
  },

  // ---------------- Archive and awards ----------------

  "GET /admin/archive": archive,
  "DELETE /admin/archive/:id": ({ user, params }) => {
    const p = projectFor(user, params.id);
    if (one("award", (a) => a.archivedProjectId === p.id)) fail(409, "This project has awards. Remove the awards first.");
    remove("archivedProject", (x) => x.id === p.id);
    return { message: `“${p.title}” was removed from the archive` };
  },
  "GET /admin/archive/import-template": ({ user }) => download(template("PROJECT", user), "past-projects-template.xlsx"),
  // Import of past projects: checks every row first, then saves the correct ones
  "POST /admin/archive/import": async ({ user, body, file }) => {
    const rows = await sheetRows("PROJECT", user, file), seen = new Set();
    for (const { d, errors } of rows) {
      const key = `${d.title.toLowerCase()}|${d.year}`;
      if (d.title.length < 3) errors.push("Title is missing");
      if (d.abstract.length < 20) errors.push("Abstract is missing or too short");
      if (!(Number(d.year) > 1990)) errors.push("Year is missing or invalid");
      if (seen.has(key) || one("archivedProject", (p) => `${p.title.toLowerCase()}|${p.year}` === key)) errors.push("Already in the archive");
      seen.add(key);
    }
    if (body.dryRun !== "false") return { dryRun: true, rows: rows.map(({ row, d, errors }) => ({ row, title: d.title, year: Number(d.year) || null, errors })), summary: summaryOf(rows) };
    const valid = rows.filter((r) => !r.errors.length);
    valid.forEach(({ d }) => insert("archivedProject", { groupId: null, departmentId: d.departmentId, year: Number(d.year), batch: d.batch || null, title: d.title, abstract: d.abstract, features: splitList(d.features, /\n|;/), futureWork: d.futureWork || null, techStack: splitList(d.techStack, ","), domain: d.domain || null, supervisorName: d.supervisorName || null, teamMembers: splitList(d.teamMembers, ","), finalGrade: d.finalGrade ? Number(d.finalGrade) : null, archivedAt: now() }));
    return { dryRun: false, created: valid.length, failed: rows.filter((r) => r.errors.length).map(({ row, d, errors }) => ({ row, title: d.title, errors })) };
  },
  // Archives one group
  "POST /admin/groups/:id/archive": ({ user, params }) => {
    const group = groupFor(user, params.id), problem = archiveGroup(group, sessionScores(group.sessionId).results);
    if (problem) fail(400, `Can't archive: ${problem}`);
    return { archivedProject: one("archivedProject", (p) => p.groupId === group.id) };
  },
  // Archives a whole session and lists the groups that were skipped
  "POST /admin/sessions/:id/archive": ({ user, params }) => {
    const session = sessionFor(user, params.id), { results } = sessionScores(session.id), summary = { archived: 0, skipped: [] };
    for (const g of inSession(session).filter((x) => x.status !== "ARCHIVED")) {
      const reason = archiveGroup(g, results);
      if (reason) summary.skipped.push({ group: g.name, reason });
      else summary.archived++;
    }
    return summary;
  },
  "GET /admin/awards": ({ user }) => {
    const rows = all("award").map((a) => { const p = byId("archivedProject", a.archivedProjectId); return { ...a, departmentId: p.departmentId, archivedProject: { ...pick(p, "id title year batch teamMembers"), department: pick(byId("department", p.departmentId), "code") } }; });
    return { awards: sort(rows.filter((a) => isSuper(user) || a.departmentId === user.departmentId), "-awardedAt", "position").map((a) => omit(a, "departmentId")) };
  },
  "POST /admin/awards": ({ user, body }) => {
    projectFor(user, body.archivedProjectId);
    return { award: insert("award", { position: null, isPublished: false, ...body, awardedAt: now() }) };
  },
  // Awards for the first three places
  "POST /admin/sessions/:id/awards/positions": ({ user, params }) => {
    const session = sessionFor(user, params.id), created = [];
    for (const s of sessionScores(session.id).results.filter((r) => r.rank && r.rank <= 3)) {
      const p = one("archivedProject", (x) => x.groupId === s.id);
      if (p && !one("award", (a) => a.archivedProjectId === p.id && a.type === "POSITION")) created.push(insert("award", { archivedProjectId: p.id, type: "POSITION", position: s.rank, title: `${["1st", "2nd", "3rd"][s.rank - 1]} Position — ${session.name}`, isPublished: false, awardedAt: now() }));
    }
    return { created, message: created.length ? `${created.length} position awards created. Review and publish them.` : "No new awards. Archive the groups first, or positions already exist." };
  },
  // Shows or hides an award
  "PATCH /admin/awards/:id/publish": ({ user, params, body }) => {
    const award = byId("award", params.id) || fail(404, "Award not found"), p = projectFor(user, award.archivedProjectId);
    award.isPublished = body.isPublished !== false;
    if (award.isPublished && p.groupId) notify(memberIds(p.groupId), "RESULT_PUBLISHED", "Congratulations! 🏆", `Your project "${p.title}" received: ${award.title}`, "/hall-of-fame");
    return { award };
  },
  "DELETE /admin/awards/:id": ({ user, params }) => {
    const award = byId("award", params.id) || fail(404, "Award not found");
    projectFor(user, award.archivedProjectId);
    remove("award", (a) => a.id === award.id);
    return { message: "Award removed" };
  },

  // ---------------- Notices, handbook, settings, data ----------------

  // Sends an announcement to a session, a department or everyone
  "POST /admin/announcements": ({ user, body }) => {
    const session = body.sessionId ? sessionFor(user, body.sessionId) : null, departmentId = session?.departmentId || (isSuper(user) ? body.departmentId || null : user.departmentId);
    const announcement = insert("announcement", { title: body.title, content: body.content, departmentId, sessionId: session?.id || null, authorId: user.id });
    const people = new Set((session ? inSession(session).flatMap((g) => [g.supervisorId, ...memberIds(g.id)]) : all("user", (u) => u.isActive && u.id !== user.id && (!departmentId || u.departmentId === departmentId)).map((u) => u.id)).filter(Boolean));
    notify([...people], "ANNOUNCEMENT", body.title, body.content.slice(0, 300), "/announcements");
    return { announcement, recipients: people.size };
  },
  "DELETE /admin/announcements/:id": ({ user, params }) => {
    const a = byId("announcement", params.id) || fail(404, "Announcement not found");
    if (a.departmentId) assertDepartment(user, a.departmentId);
    else if (!isSuper(user)) fail(403, "Only the super admin can remove university-wide announcements");
    remove("announcement", (x) => x.id === a.id);
    return { message: "Announcement deleted" };
  },
  // Handbook documents, with the number of parts
  "GET /admin/knowledge": ({ user }) => {
    const docs = {};
    for (const c of all("knowledgeChunk", (x) => isSuper(user) || !x.departmentId || x.departmentId === user.departmentId)) {
      const d = (docs[`${c.departmentId}|${c.document}`] ||= { document: c.document, fileName: c.fileName, departmentId: c.departmentId, department: pick(byId("department", c.departmentId), "id code name"), chunks: 0, uploadedAt: c.createdAt, canDelete: isSuper(user) || c.departmentId === user.departmentId });
      d.chunks++;
      if (c.createdAt > d.uploadedAt) d.uploadedAt = c.createdAt;
    }
    return { documents: sort(Object.values(docs), "-uploadedAt") };
  },
  // Splits a document into parts, so the assistant can find the right one
  "POST /admin/knowledge": async ({ user, body, file }) => {
    if (!file) fail(400, "Choose a file to upload");
    const document = (body.title || file.name.replace(/\.\w+$/, "")).trim(), departmentId = isSuper(user) ? body.departmentId || null : user.departmentId;
    const text = /\.(txt|md)$/i.test(file.name) ? await file.text() : `Uploaded document: ${document}. The demo can't read PDF text; upload a TXT or Markdown file to let the assistant answer from it.`;
    const parts = text.split(/\n\s*\n/).map((p) => p.trim()).filter((p) => p.length > 20).slice(0, 60);
    remove("knowledgeChunk", (c) => c.document === document && c.departmentId === departmentId);
    (parts.length ? parts : [text.trim() || document]).forEach((content, i) => insert("knowledgeChunk", { departmentId, document, fileName: file.name, chunkIndex: i, uploadedById: user.id, source: `${document}, part ${i + 1}`, content }));
    return { document, chunks: Math.max(1, parts.length) };
  },
  "POST /admin/knowledge/delete": ({ user, body }) => {
    if (!isSuper(user) && body.departmentId !== user.departmentId) fail(403, "You can only manage your own department's documents");
    return { deleted: remove("knowledgeChunk", (c) => c.document === body.document && c.departmentId === (body.departmentId || null)) || fail(404, "Document not found") };
  },
  // Rules of a department
  "GET /admin/departments/:id/settings": ({ user, params }) => {
    assertDepartment(user, params.id);
    return { department: pick(byId("department", params.id), "id name code"), settings: settingsOf(params.id) };
  },
  // Saves the rules after checking that they fit together
  "PATCH /admin/departments/:id/settings": ({ user, params, body }) => {
    assertDepartment(user, params.id);
    const next = { ...settingsOf(params.id), ...body }, weight = next.internalWeight + next.midWeight + next.finalWeight;
    if (next.minGroupSize > next.maxGroupSize) fail(400, "Minimum group size cannot be larger than maximum group size");
    if (Math.abs(weight - 100) > 0.01) fail(400, `Evaluation weights must add up to 100% (they add up to ${weight}%)`);
    if (next.similarThreshold >= next.duplicateThreshold) fail(400, "Similar threshold must be lower than duplicate threshold");
    return { settings: Object.assign(settingsOf(params.id), body, { updatedAt: now() }) };
  },
  // Institutes with their departments
  "GET /admin/institutes": superOnly(() => ({
    institutes: sort(all("institute"), "name").map((i) => ({
      ...i, departments: sort(all("department", (d) => d.instituteId === i.id), "name").map((d) => ({ ...d, _count: Object.fromEntries([["users", "user"], ["groups", "group"], ["sessions", "session"]].map(([k, t]) => [k, count(t, (r) => r.departmentId === d.id)])) })),
    })),
  })),
  "POST /admin/institutes": superOnly(({ body }) => {
    const code = body.code.trim().toUpperCase();
    if (one("institute", (i) => i.code === code)) fail(409, "This code is already in use");
    return { institute: insert("institute", { name: body.name.trim(), code }) };
  }),
  // New department with default rules
  "POST /admin/departments": superOnly(({ body }) => {
    const code = body.code.trim().toUpperCase();
    if (one("department", (d) => d.code === code)) fail(409, "This code is already in use");
    const department = insert("department", { name: body.name.trim(), code, instituteId: body.instituteId });
    insert("departmentSettings", { departmentId: department.id, minGroupSize: 2, maxGroupSize: 3, maxGroupsPerSupervisor: 5, maxPendingRequests: 3, requestExpiryDays: 5, allowCrossDeptGroups: false, allowCrossDeptSupervision: false, duplicateThreshold: 0.85, similarThreshold: 0.65, internalWeight: 0, midWeight: 40, finalWeight: 60, updatedAt: now() });
    return { department };
  }),
  // Tables of the data explorer
  "GET /admin/data": ({ user, query }) => {
    const dep = isSuper(user) ? query.departmentId : user.departmentId;
    return { tables: Object.entries(DATASETS).map(([key, ds]) => ({ key, label: ds.label, description: ds.description, count: count(ds.table, (r) => !dep || ds.scope(r, dep)) })) };
  },
  // Rows of one table, as a page or a CSV file
  "GET /admin/data/:table": ({ user, params, query }) => {
    const ds = DATASETS[params.table] || fail(404, "Unknown table"), dep = isSuper(user) ? query.departmentId : user.departmentId;
    let rows = sort(all(ds.table, (r) => (!dep || ds.scope(r, dep)) && (!query.filter || r[ds.filter?.field] === query.filter)), ...ds.order).map((r) => flatten(ds, r));
    if (query.search) rows = rows.filter((r) => ds.search.some((k) => has(r[k], query.search)));
    if (query.format === "csv") {
      const cell = (v) => (/[",\n]/.test(String(v ?? "")) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ""));
      const lines = [ds.columns.map((c) => cell(c.label)), ...rows.map((r) => ds.columns.map((c) => cell(r[c.key])))].map((l) => l.join(","));
      return download(new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv" }), `${params.table}.csv`);
    }
    const page = paginate(rows, query, 25);
    return { table: { key: params.table, label: ds.label, description: ds.description, columns: ds.columns, filter: ds.filter || null }, rows: page.rows, pagination: { ...page.pagination, totalPages: Math.max(1, page.pagination.totalPages) } };
  },
};
