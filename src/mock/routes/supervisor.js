// Supervisor pages: dashboard, requests, marking, office hours and formal requests

import { all, byId, count, endOfDay, fail, insert, now, omit, one, pick, remove, sort } from "../db";
import { assertDepartment, assertNotEvaluator, cancelMeetings, capacity, healthOf, memberIds, membersOf, nameOf, nextDeadline, notify, overdueTasks, profileOf, rubricMax, settingsOf, studentBrief, touch, weightsOf, withTotal } from "../shared";

// Text for each reason, used in the notification
const REASON = { CAPACITY_FULL: "Supervisor capacity is full", NOT_MY_AREA: "Project is outside the supervisor's research area", IDEA_NEEDS_REFINEMENT: "The idea needs more refinement", OTHER: "Other reason" };
const TYPE = { DEADLINE_EXTENSION: "Deadline extension", MEMBER_CHANGE: "Member change", SUPERVISOR_CHANGE: "Supervisor change" };

// Finds a request that is still open and not expired
function pendingRequest(user, id) {
  const r = one("supervisionRequest", (x) => x.id === id && x.supervisorId === user.id) || fail(404, "Request not found");
  if (r.status !== "PENDING") fail(409, `This request is already ${r.status.toLowerCase()}`);
  if (r.expiresAt < now()) fail(409, "This request has expired");
  return r;
}

// ---------------- Formal change requests (also used by the coordinator and the workspace) ----------------

// The supervisor decides about task deadlines; the coordinator decides the rest
const bySupervisor = (r) => r.type === "DEADLINE_EXTENSION" && !!r.taskId;
// True if this person may decide the request
export function canDecide(user, r) {
  const group = byId("group", r.groupId);
  return (bySupervisor(r) && group.supervisorId === user.id) || user.role === "SUPER_ADMIN" || (user.role === "DEPT_ADMIN" && user.departmentId === group.departmentId);
}
// A request with all names the page needs
export function requestView(user, r) {
  const group = byId("group", r.groupId);
  return {
    ...r,
    requester: pick(byId("user", r.requesterId), "id name"),
    targetUser: pick(byId("user", r.targetUserId), "id name"),
    decidedBy: pick(byId("user", r.decidedById), "id name role"),
    milestone: pick(byId("milestone", r.milestoneId), "id title dueDate"),
    task: pick(byId("task", r.taskId), "id title dueDate"),
    group: { ...pick(group, "id name projectTitle departmentId status supervisorId"), supervisor: group.supervisorId ? { name: nameOf(group.supervisorId) } : null },
    canDecide: r.status === "PENDING" && canDecide(user, r),
  };
}
// Requests this person may see, waiting ones first by default
export function listChangeRequests({ user, query }) {
  const status = query.status || "PENDING";
  const rows = all("changeRequest", (r) => {
    const g = byId("group", r.groupId);
    return r.status === status && (user.role === "SUPER_ADMIN" || (user.role === "SUPERVISOR" ? g.supervisorId === user.id : g.departmentId === user.departmentId));
  });
  return { requests: sort(rows, status === "PENDING" ? "createdAt" : "-createdAt").map((r) => requestView(user, r)) };
}
// Approves or declines a request, and makes the change
export function decideChangeRequest({ user, params, body }) {
  const r = byId("changeRequest", params.id) || fail(404, "Request not found"), group = byId("group", r.groupId);
  if (user.role !== "SUPERVISOR") assertDepartment(user, group.departmentId);
  if (!canDecide(user, r)) fail(403, bySupervisor(r) ? "The group's supervisor decides task extensions" : "The FYP coordinator decides this request");
  if (r.status !== "PENDING") fail(409, `This request is already ${r.status.toLowerCase()}`);
  const { approve, note, newDueDate, newSupervisorId } = body;
  // More time: moves the deadline of the task or milestone
  if (approve && r.type === "DEADLINE_EXTENSION") {
    const dueDate = newDueDate ? endOfDay(newDueDate) : r.requestedDate;
    if (dueDate <= now()) fail(400, newDueDate ? "The new deadline must be in the future" : "The date they asked for has already passed. Choose a new deadline.");
    if (r.taskId) byId("task", r.taskId).dueDate = dueDate;
    else {
      remove("milestoneExtension", (e) => e.groupId === group.id && e.milestoneId === r.milestoneId);
      insert("milestoneExtension", { groupId: group.id, milestoneId: r.milestoneId, dueDate });
    }
  }
  // Member leaves: their open tasks lose the assignee, and a leader is replaced
  if (approve && r.type === "MEMBER_CHANGE") {
    const leaving = membersOf(group.id).find((m) => m.userId === r.targetUserId) || fail(409, "This person is no longer in the group");
    remove("groupMember", (m) => m.id === leaving.id);
    const next = membersOf(group.id)[0];
    if (leaving.isLeader && next) next.isLeader = true;
    all("task", (t) => t.groupId === group.id && t.assigneeId === r.targetUserId && ["TODO", "IN_PROGRESS"].includes(t.status)).forEach((t) => (t.assigneeId = null));
    notify([r.targetUserId], "SYSTEM", "You've left the group", `The coordinator approved your removal from ${group.name}. You can now join another group.`, "/student/group");
  }
  // New supervisor: checks slots and conflicts, then moves the group
  if (approve && r.type === "SUPERVISOR_CHANGE") {
    if (!newSupervisorId) fail(400, "Choose the new supervisor");
    if (newSupervisorId === group.supervisorId) fail(400, "That's already the group's supervisor");
    const cap = capacity(newSupervisorId);
    if (!cap.available && !body.force) fail(409, `${nameOf(newSupervisorId)} is at full capacity (${cap.current}/${cap.max})`);
    assertNotEvaluator(group.id, newSupervisorId);
    if (group.supervisorId) {
      cancelMeetings(group.id, group.supervisorId);
      notify([group.supervisorId], "SYSTEM", "Group reassigned", `${group.name} has moved to ${nameOf(newSupervisorId)}.`, "/supervisor/dashboard");
    }
    Object.assign(group, { supervisorId: newSupervisorId, supervisorAssignedAt: now() });
    notify([newSupervisorId], "SYSTEM", "New group assigned", `You now supervise ${group.name}`, `/workspace/${group.id}`);
  }
  Object.assign(r, { status: approve ? "APPROVED" : "REJECTED", decidedById: user.id, decisionNote: note || null, decidedAt: now() });
  notify(memberIds(group.id), "CHANGE_REQUEST", `${TYPE[r.type]} ${approve ? "approved" : "declined"}`, note || (approve ? "Your request was approved." : "Your request was declined."), `/workspace/${group.id}/requests`);
  return { message: approve ? "Request approved" : "Request declined" };
}

// A group in the form the marking page needs
const evalGroup = (g) => ({ ...pick(g, "id name projectTitle departmentId"), members: membersOf(g.id).map((m) => ({ user: pick(byId("user", m.userId), "id name") })) });

export default {
  // Groups of the supervisor, worst health first
  "GET /supervisor/dashboard": ({ user }) => {
    const groups = sort(all("group", (g) => g.supervisorId === user.id && g.status !== "ARCHIVED"), "lastActivityAt").map((g) => ({
      ...pick(g, "id name projectTitle status progress riskScore riskUpdatedAt lastActivityAt"),
      riskReasons: g.riskReasons || [],
      session: pick(byId("session", g.sessionId), "id name"),
      members: membersOf(g.id).map((m) => pick(byId("user", m.userId), "id name avatarUrl")),
      overdueTasks: overdueTasks(g.id),
      pendingReviews: count("submission", (s) => s.groupId === g.id && s.status === "SUBMITTED"),
      pendingMeetings: count("meetingLog", (m) => m.groupId === g.id && m.status === "PENDING"),
      nextDeadline: nextDeadline(g),
      statusColor: healthOf(g),
    }));
    const sum = (key) => groups.reduce((s, g) => s + g[key], 0);
    return {
      groups: sort(groups, (g) => ["red", "amber", "green"].indexOf(g.statusColor)),
      summary: {
        totalGroups: groups.length, needAttention: groups.filter((g) => g.statusColor !== "green").length, pendingReviews: sum("pendingReviews"), pendingMeetings: sum("pendingMeetings"),
        pendingRequests: count("supervisionRequest", (r) => r.supervisorId === user.id && r.status === "PENDING" && r.expiresAt > now()),
      },
      capacity: capacity(user.id),
    };
  },
  "GET /supervisor/profile": ({ user }) => ({ user: { ...pick(user, "id name email avatarUrl githubUsername"), supervisorProfile: profileOf(user.id), department: pick(byId("department", user.departmentId), "name code") }, capacity: capacity(user.id) }),
  "PATCH /supervisor/profile": ({ user, body }) => {
    const { githubUsername, ...profile } = body;
    if (githubUsername !== undefined) user.githubUsername = githubUsername || null;
    Object.assign(profileOf(user.id), profile);
    return { user: { ...pick(user, "id name githubUsername"), supervisorProfile: profileOf(user.id) } };
  },

  // ---------------- Supervision requests ----------------

  // Requests to this supervisor
  "GET /supervisor/requests": ({ user, query }) => {
    const status = query.status || "PENDING";
    const requests = sort(all("supervisionRequest", (r) => r.supervisorId === user.id && r.status === status), status === "PENDING" ? "createdAt" : "-createdAt").map((r) => {
      const g = byId("group", r.groupId);
      return { ...r, group: { ...g, members: membersOf(g.id).map((m) => ({ ...m, user: studentBrief(m.userId, "rollNumber program cgpa skills", "id name email avatarUrl") })), session: pick(byId("session", g.sessionId), "name") } };
    });
    return { requests, capacity: capacity(user.id) };
  },
  // Accepts a group and cancels its other requests
  "POST /supervisor/requests/:id/accept": ({ user, params }) => {
    const r = pendingRequest(user, params.id), group = byId("group", r.groupId), size = memberIds(group.id).length, min = settingsOf(group.departmentId).minGroupSize;
    if (!capacity(user.id).available) fail(400, "You have reached your maximum number of groups");
    if (group.supervisorId) fail(409, "This group was just accepted by another supervisor");
    if (size < min) fail(409, `This group has only ${size} member${size === 1 ? "" : "s"} now and needs at least ${min}. Accept it after they add someone.`);
    Object.assign(group, { supervisorId: user.id, supervisorAssignedAt: now(), status: "SUPERVISOR_ASSIGNED" });
    touch(group.id);
    for (const x of all("supervisionRequest", (o) => o.groupId === group.id && o.status === "PENDING")) {
      Object.assign(x, { status: x.id === r.id ? "ACCEPTED" : "CANCELLED", respondedAt: now() });
      if (x.id !== r.id) notify([x.supervisorId], "SYSTEM", "Request withdrawn", `"${group.name}" has been accepted by another supervisor`, "/supervisor/requests");
    }
    notify(memberIds(group.id), "REQUEST_ACCEPTED", "Supervisor assigned", `${user.name} accepted your group. Your project workspace is now open.`, `/workspace/${group.id}`);
    return { message: `You are now supervising "${group.name}"`, groupId: group.id };
  },
  // Declines a request with a reason
  "POST /supervisor/requests/:id/reject": ({ user, params, body }) => {
    const r = pendingRequest(user, params.id);
    Object.assign(r, { status: "REJECTED", rejectionReason: body.reason, rejectionNote: body.note || null, respondedAt: now() });
    notify(memberIds(r.groupId), "REQUEST_REJECTED", "Supervision request declined", `${user.name} declined your request. Reason: ${REASON[body.reason]}${body.note ? ` — ${body.note}` : ""}. You can request another supervisor.`, "/student/supervisors");
    return { message: "Request declined" };
  },
  // Endorses a proposal or asks for a revision
  "POST /supervisor/groups/:groupId/proposals/:id/review": ({ user, params, body }) => {
    const group = one("group", (g) => g.id === params.groupId && g.supervisorId === user.id) || fail(404, "Group not found");
    const p = one("proposal", (x) => x.id === params.id && x.groupId === group.id) || fail(404, "Proposal not found");
    if (p.status !== "SUBMITTED") fail(400, "Only submitted proposals can be reviewed");
    if (p.supervisorApproved) fail(409, "You already endorsed this proposal; it's waiting for the coordinator");
    p.supervisorComment = body.comment || null;
    if (body.decision === "APPROVE") {
      p.supervisorApproved = true;
      notify(memberIds(group.id), "PROPOSAL_STATUS", "Proposal endorsed by supervisor", "Your supervisor endorsed your proposal. It's now with the FYP coordinator for final approval.", "/student/proposal");
      notify(all("user", (u) => u.role === "DEPT_ADMIN" && u.departmentId === group.departmentId).map((u) => u.id), "PROPOSAL_STATUS", "Proposal ready for approval", `${user.name} endorsed "${p.title}" (${group.name})`, "/admin/proposals");
      return { message: "Proposal endorsed and sent to the coordinator" };
    }
    p.status = group.status = "REVISION_REQUIRED";
    notify(memberIds(group.id), "PROPOSAL_STATUS", "Proposal needs revision", body.comment || "Your supervisor requested changes to your proposal.", "/student/proposal");
    return { message: "Revision requested" };
  },
  // Sends a message to all or some groups
  "POST /supervisor/broadcast": ({ user, body }) => {
    const groups = all("group", (g) => g.supervisorId === user.id && g.status !== "ARCHIVED" && (!body.groupIds?.length || body.groupIds.includes(g.id)));
    if (!groups.length) fail(400, "No matching groups to send to");
    const people = groups.flatMap((g) => memberIds(g.id));
    notify(people, "ANNOUNCEMENT", body.title, `${user.name}: ${body.message}`, "/notifications");
    return { message: `Sent to ${people.length} students in ${groups.length} groups` };
  },

  // ---------------- Marking ----------------

  // Groups this supervisor has to mark
  "GET /supervisor/evaluations": ({ user }) => {
    const own = all("group", (g) => g.supervisorId === user.id && !["ARCHIVED", "FORMING", "SEEKING_SUPERVISOR"].includes(g.status));
    const onPanel = all("panelMember", (m) => m.userId === user.id).map((m) => m.panelId);
    const session = (id, keys = "id name resultsPublished") => pick(byId("session", id), keys);
    const allPanels = all("evaluationPanel", (p) => onPanel.includes(p.id));
    const depts = [...new Set([...own.map((g) => g.departmentId), ...allPanels.map((p) => byId("session", p.sessionId).departmentId)])];
    return {
      internal: own.filter((g) => weightsOf(g.departmentId).INTERNAL > 0).map((g) => ({ ...evalGroup(g), session: session(g.sessionId) })),
      panels: sort(allPanels.filter((p) => weightsOf(byId("session", p.sessionId).departmentId)[p.type] > 0), "scheduledAt").map((p) => ({
        ...p,
        session: session(p.sessionId, "id name resultsPublished departmentId"),
        groups: all("panelGroup", (x) => x.panelId === p.id).map((x) => ({ ...x, group: { ...evalGroup(byId("group", x.groupId)), supervisorId: byId("group", x.groupId).supervisorId } })).filter((x) => x.group.supervisorId !== user.id),
      })),
      rubrics: all("rubric", (r) => depts.includes(r.departmentId)).map(withTotal),
      myEvaluations: all("evaluation", (e) => e.evaluatorId === user.id).map((e) => pick(e, "id groupId studentId type totalMarks rubricId createdAt")),
    };
  },
  // Saves marks after checking who may mark and the maximum of each criterion
  "POST /supervisor/evaluations": ({ user, body }) => {
    const { groupId, type, rubricId, scores } = body, studentId = body.studentId || null;
    const group = byId("group", groupId) || fail(404, "Group not found"), rubric = byId("rubric", rubricId) || fail(400, "Rubric not found for this department");
    if (byId("session", group.sessionId).resultsPublished) fail(409, "Results for this session are published; marks are locked");
    if (type === "INTERNAL" && group.supervisorId !== user.id) fail(403, "Only the group's supervisor gives internal marks");
    if (type !== "INTERNAL" && group.supervisorId === user.id) fail(403, "Supervisors can't evaluate their own group's presentation");
    if (rubric.type !== type) fail(400, `This rubric is for ${rubric.type} evaluations`);
    for (const c of rubric.criteria) {
      if (scores[c.name] === undefined) fail(400, `Missing scores for: ${c.name}`);
      if (scores[c.name] > c.maxMarks) fail(400, `"${c.name}" can't exceed ${c.maxMarks}`);
    }
    const data = { rubricId, scores, totalMarks: Math.round(rubric.criteria.reduce((s, c) => s + Number(scores[c.name]), 0) * 100) / 100, comments: body.comments || null };
    // A second save changes the earlier marks
    const existing = one("evaluation", (e) => e.groupId === groupId && e.evaluatorId === user.id && e.type === type && e.studentId === studentId);
    const evaluation = existing ? Object.assign(existing, data) : insert("evaluation", { ...data, groupId, type, evaluatorId: user.id, studentId });
    return { evaluation, maxMarks: rubricMax(rubric.criteria) };
  },

  // ---------------- Office hours and formal requests ----------------

  // Weekly office hours
  "GET /supervisor/office-hours": ({ user }) => ({ hours: sort(all("officeHour", (h) => h.supervisorId === user.id), "weekday", "startTime").map((h) => omit(h, "createdAt")) }),
  // Saves office hours; times on one day can't overlap
  "PUT /supervisor/office-hours": ({ user, body }) => {
    const { hours, tzOffsetMinutes } = body;
    for (const h of hours) {
      if (h.startTime >= h.endTime) fail(400, "Each window must end after it starts");
      if (hours.some((o) => o !== h && o.weekday === h.weekday && o.startTime < h.endTime && o.endTime > h.startTime)) fail(400, "Two of your windows overlap on the same day. Join them or change the times.");
    }
    remove("officeHour", (h) => h.supervisorId === user.id);
    hours.forEach((h) => insert("officeHour", { slotMinutes: 30, location: null, ...h, supervisorId: user.id, tzOffsetMinutes: tzOffsetMinutes ?? -300 }));
    return { message: hours.length ? "Office hours saved. Your groups can now book meetings." : "Office hours cleared" };
  },
  // Coming meetings
  "GET /supervisor/bookings": ({ user }) => ({
    bookings: sort(all("meetingBooking", (b) => b.supervisorId === user.id && b.status === "BOOKED" && b.endsAt >= now()), "startsAt").map((b) => ({ ...b, group: pick(byId("group", b.groupId), "id name projectTitle"), createdBy: pick(byId("user", b.createdById), "name") })),
  }),
  "GET /supervisor/change-requests": listChangeRequests,
  "POST /supervisor/change-requests/:id/decide": decideChangeRequest,
};
