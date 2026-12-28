// Student pages: group, supervisors, requests, proposal and results

import { all, byId, count, daysFromNow, fail, has, insert, now, one, pick, remove, sort } from "../db";
import { ORDER, activeSession, capacity, latestGroup, latestProposal, memberIds, membersOf, nextDeadline, notify, profileOf, rubricMax, sessionScores, settingsOf, studentBrief, studentGroup, supervisorBrief, touch } from "../shared";
import { checkOriginality, recommendSupervisors } from "../ai";
import { deleteFile, putFile } from "../fileStore";

// Members can change only in these two stages
const FORMING = ["FORMING", "SEEKING_SUPERVISOR"];

// These helpers find what a request needs, or stop it with an error
const needSession = (user) => activeSession(user.departmentId) || fail(404, "There is no active FYP session in your department yet");
const needGroup = (user) => studentGroup(user.id, needSession(user).id) || fail(404, "You are not in a group yet");
const viewGroup = (user) => (activeSession(user.departmentId) ? needGroup(user) : latestGroup(user.id) || needSession(user));
// Stops everyone who isn't the group leader
function needLeader(user, group) {
  if (!one("groupMember", (m) => m.groupId === group.id && m.userId === user.id)?.isLeader) fail(403, "Only the group leader can do this");
}
// Invitations that are still open
const pendingInvites = (test) => all("groupInvite", (i) => i.status === "PENDING" && test(i));
// Members of a group with their student details
const members = (groupId) => membersOf(groupId).map((m) => ({ ...m, user: studentBrief(m.userId) }));

// Moves the group to the next stage when it has enough members, or back
function resizeStatus(group) {
  const size = memberIds(group.id).length, { minGroupSize } = settingsOf(group.departmentId);
  if (size < minGroupSize) group.status = "FORMING";
  else if (group.status === "FORMING") group.status = "SEEKING_SUPERVISOR";
}

// Supervisors this student may ask
function supervisorsFor(user) {
  const settings = settingsOf(user.departmentId);
  const institute = byId("department", user.departmentId).instituteId;
  const allowed = all("department", (d) => d.id === user.departmentId || (settings.allowCrossDeptSupervision && d.instituteId === institute)).map((d) => d.id);
  return sort(all("user", (u) => u.role === "SUPERVISOR" && u.isActive && allowed.includes(u.departmentId)), "name");
}

// Runs the originality check and saves its report
export function runOriginalityCheck(proposal) {
  const { departmentId } = byId("group", proposal.groupId);
  return insert("originalityReport", { proposalId: proposal.id, ...checkOriginality({ title: proposal.title, text: proposal.abstract, features: proposal.features, departmentId }) });
}
export const withReport = (p) => ({ ...p, originalityReports: sort(all("originalityReport", (r) => r.proposalId === p.id), "-createdAt").slice(0, 1) });

// Finds a proposal and checks that it belongs to the student's group
function myProposal(user, id) {
  const group = needGroup(user);
  const proposal = one("proposal", (p) => p.id === id && p.groupId === group.id) || fail(404, "Proposal not found");
  return { group, proposal };
}

export default {
  // Everything for the student's dashboard
  "GET /student/dashboard": ({ user }) => {
    const active = activeSession(user.departmentId);
    const group = active ? studentGroup(user.id, active.id) : latestGroup(user.id);
    const myOpenTasks = group ? sort(all("task", (t) => t.groupId === group.id && t.assigneeId === user.id && ["TODO", "IN_PROGRESS"].includes(t.status)), "dueDate").slice(0, 10) : [];
    return {
      session: active || byId("session", group?.sessionId),
      group: group && { ...group, supervisor: supervisorBrief(group.supervisorId) },
      nextMilestone: !active ? null : group ? nextDeadline(group) : sort(all("milestone", (m) => m.sessionId === active.id && m.dueDate >= now()), "dueDate")[0] || null,
      myOpenTasks,
      overdueTasks: myOpenTasks.filter((t) => t.dueDate && t.dueDate < now()).length,
      unreadNotifications: count("notification", (n) => n.userId === user.id && !n.isRead),
      pendingInvites: pendingInvites((i) => i.invitedUserId === user.id).length,
      proposalStatus: (group && latestProposal(group.id)?.status) || null,
    };
  },

  // ---------------- Group ----------------

  // The student's group with members, invitations and size limits
  "GET /student/group": ({ user }) => {
    const group = viewGroup(user), settings = settingsOf(group.departmentId);
    return {
      group: {
        ...group,
        session: pick(byId("session", group.sessionId), "id name allocationDeadline"),
        supervisor: supervisorBrief(group.supervisorId),
        members: members(group.id),
        invites: pendingInvites((i) => i.groupId === group.id).map((i) => ({ ...i, invitedUser: studentBrief(i.invitedUserId) })),
      },
      limits: pick(settings, "minGroupSize maxGroupSize"),
    };
  },
  // New group; the creator becomes the leader
  "POST /student/group": ({ user, body }) => {
    const session = needSession(user);
    if (studentGroup(user.id, session.id)) fail(409, "You are already in a group this session");
    const group = insert("group", {
      name: body.name.trim(), sessionId: session.id, departmentId: user.departmentId, supervisorId: null, supervisorAssignedAt: null, status: "FORMING",
      projectTitle: null, domain: null, githubRepoUrl: null, progress: 0, riskScore: null, riskReasons: null, riskUpdatedAt: null, lastActivityAt: now(),
    });
    insert("groupMember", { groupId: group.id, userId: user.id, isLeader: true, lastReadAt: null, joinedAt: now() });
    resizeStatus(group);
    pendingInvites((i) => i.invitedUserId === user.id).forEach((i) => (i.status = "DECLINED"));
    return { group };
  },
  // Invites a classmate, after checking every rule
  "POST /student/group/invites": ({ user, body }) => {
    const group = needGroup(user), settings = settingsOf(group.departmentId);
    needLeader(user, group);
    if (!FORMING.includes(group.status)) fail(400, "Members can't be added after a supervisor is assigned");
    if (memberIds(group.id).length + pendingInvites((i) => i.groupId === group.id).length >= settings.maxGroupSize) fail(400, `Groups can have at most ${settings.maxGroupSize} members (including pending invites)`);
    const roll = String(body.rollNumber || "").toLowerCase();
    const invitee = body.email
      ? one("user", (u) => u.role === "STUDENT" && u.isActive && u.email === body.email.toLowerCase())
      : byId("user", one("studentProfile", (s) => s.rollNumber.toLowerCase() === roll)?.userId);
    if (!invitee) fail(404, "No active student found with that roll number or email");
    if (invitee.id === user.id) fail(400, "You can't invite yourself");
    if (invitee.departmentId !== group.departmentId && !settings.allowCrossDeptGroups) fail(400, "This student is in a different department");
    if (studentGroup(invitee.id, group.sessionId)) fail(409, "This student is already in a group");
    if (pendingInvites((i) => i.groupId === group.id && i.invitedUserId === invitee.id).length) fail(409, "This student already has a pending invite");
    remove("groupInvite", (i) => i.groupId === group.id && i.invitedUserId === invitee.id);
    const invite = insert("groupInvite", { groupId: group.id, invitedUserId: invitee.id, status: "PENDING" });
    notify([invitee.id], "GROUP_INVITE", "Group invitation", `${user.name} invited you to join "${group.name}"`, "/student/invites");
    return { invite };
  },
  "DELETE /student/group/invites/:id": ({ user, params }) => {
    const group = needGroup(user);
    needLeader(user, group);
    if (!remove("groupInvite", (i) => i.id === params.id && i.groupId === group.id)) fail(404, "Invite not found");
    return { message: "Invite cancelled" };
  },
  // The leader removes a member
  "DELETE /student/group/members/:id": ({ user, params }) => {
    const group = needGroup(user);
    needLeader(user, group);
    if (!FORMING.includes(group.status)) fail(400, "Members can't be removed after a supervisor is assigned");
    if (params.id === user.id) fail(400, "Use 'leave group' to remove yourself");
    if (!remove("groupMember", (m) => m.groupId === group.id && m.userId === params.id)) fail(404, "Member not found");
    resizeStatus(group);
    notify([params.id], "SYSTEM", "Removed from group", `You were removed from "${group.name}"`, "/student/dashboard");
    return { message: "Member removed" };
  },
  // Leaves the group; the next member becomes leader, and an empty group is deleted
  "POST /student/group/leave": ({ user }) => {
    const group = needGroup(user);
    if (!FORMING.includes(group.status)) fail(400, "You can't leave after a supervisor is assigned. Ask your coordinator.");
    const wasLeader = membersOf(group.id).find((m) => m.userId === user.id).isLeader;
    remove("groupMember", (m) => m.groupId === group.id && m.userId === user.id);
    const rest = membersOf(group.id);
    if (!rest.length) {
      remove("group", (g) => g.id === group.id);
      return { message: "You left and the empty group was removed" };
    }
    if (wasLeader) rest[0].isLeader = true;
    resizeStatus(group);
    notify(rest.map((m) => m.userId), "SYSTEM", "Member left the group", `${user.name} left "${group.name}"`, "/student/group");
    return { message: "You left the group" };
  },
  // Saves the GitHub link, if it is a GitHub address
  "PUT /student/group/github": ({ user, body }) => {
    const group = needGroup(user), url = body.githubRepoUrl;
    if (url && !/^https?:\/\/(www\.)?github\.com\/[\w.-]+\/[\w.-]+/.test(url)) fail(400, "Use a GitHub URL like https://github.com/owner/repo");
    group.githubRepoUrl = url || null;
    return { githubRepoUrl: group.githubRepoUrl };
  },
  // Invitations for this student
  "GET /student/invites": ({ user }) => ({
    invites: sort(pendingInvites((i) => i.invitedUserId === user.id), "-createdAt").map((i) => {
      const group = byId("group", i.groupId);
      return { ...i, group: { ...group, members: members(group.id), session: pick(byId("session", group.sessionId), "name") } };
    }),
  }),
  // Accepts or declines an invitation
  "POST /student/invites/:id/respond": ({ user, params, body }) => {
    const invite = pendingInvites((i) => i.id === params.id && i.invitedUserId === user.id)[0] || fail(404, "Invite not found");
    if (!body.accept) {
      invite.status = "DECLINED";
      return { message: "Invite declined" };
    }
    const group = byId("group", invite.groupId);
    if (!FORMING.includes(group.status)) fail(400, "This group is no longer accepting members");
    if (studentGroup(user.id, group.sessionId)) fail(409, "You are already in a group this session");
    if (memberIds(group.id).length >= settingsOf(group.departmentId).maxGroupSize) fail(400, "This group is already full");
    pendingInvites((i) => i.invitedUserId === user.id).forEach((i) => (i.status = "DECLINED"));
    invite.status = "ACCEPTED";
    notify(memberIds(group.id), "SYSTEM", "New group member", `${user.name} joined "${group.name}"`, "/student/group");
    insert("groupMember", { groupId: group.id, userId: user.id, isLeader: false, lastReadAt: null, joinedAt: now() });
    resizeStatus(group);
    touch(group.id);
    return { message: `You joined "${group.name}"` };
  },

  // ---------------- Supervisors and requests ----------------

  // Supervisors with open slots and the status of the group's request
  "GET /student/supervisors": ({ user, query }) => {
    const session = activeSession(user.departmentId), group = session && studentGroup(user.id, session.id);
    let supervisors = supervisorsFor(user).filter((s) => !query.search || has(s.name, query.search)).map((s) => ({
      ...pick(s, "id name email avatarUrl"),
      department: pick(byId("department", s.departmentId), "name code"),
      supervisorProfile: profileOf(s.id),
      slots: capacity(s.id),
      myRequestStatus: (group && sort(all("supervisionRequest", (r) => r.groupId === group.id && r.supervisorId === s.id), "-createdAt")[0]?.status) || null,
    }));
    if (query.area) supervisors = supervisors.filter((s) => s.supervisorProfile?.researchAreas.some((a) => has(a, query.area)));
    if (query.availableOnly === "true") supervisors = supervisors.filter((s) => s.slots.available > 0);
    return { supervisors };
  },
  // Supervisors that fit the proposal or the project idea
  "GET /student/supervisors/recommended": ({ user }) => {
    const group = needGroup(user), proposal = latestProposal(group.id);
    const text = proposal ? `${proposal.title}. ${proposal.abstract}` : sort(all("supervisionRequest", (r) => r.groupId === group.id), "-createdAt")[0]?.projectIdea;
    if (!text) fail(400, "Write your project idea first to get recommendations");
    const candidates = supervisorsFor(user).map((s) => ({ ...pick(s, "id name avatarUrl"), ...pick(profileOf(s.id), "designation researchAreas"), slots: capacity(s.id) }));
    return { recommendations: recommendSupervisors(text, candidates), basedOn: proposal ? "proposal" : "idea" };
  },
  // Checks an idea before a proposal exists
  "POST /student/idea-check": ({ user, body }) => checkOriginality({ text: body.text, departmentId: user.departmentId }),
  // Requests the group has sent
  "GET /student/requests": ({ user }) => {
    const group = viewGroup(user);
    return { requests: sort(all("supervisionRequest", (r) => r.groupId === group.id), "-createdAt").map((r) => ({ ...r, supervisor: supervisorBrief(r.supervisorId) })) };
  },
  // Sends a request to a supervisor, after checking every rule
  "POST /student/requests": ({ user, body }) => {
    const group = needGroup(user), settings = settingsOf(group.departmentId), { supervisorId, projectIdea, message } = body;
    needLeader(user, group);
    if (group.supervisorId) fail(400, "Your group already has a supervisor");
    if (memberIds(group.id).length < settings.minGroupSize) fail(400, `Your group needs at least ${settings.minGroupSize} members before requesting a supervisor`);
    const history = all("supervisionRequest", (r) => r.groupId === group.id), before = history.filter((r) => r.supervisorId === supervisorId);
    if (before.some((r) => r.status === "REJECTED")) fail(400, "This supervisor already declined your request. Please choose another supervisor.");
    if (before.some((r) => r.status === "PENDING")) fail(409, "You already have a pending request with this supervisor");
    if (history.filter((r) => r.status === "PENDING").length >= settings.maxPendingRequests) fail(400, `You can have at most ${settings.maxPendingRequests} pending requests at a time`);
    if (!capacity(supervisorId).available) fail(400, "This supervisor has no available slots");
    const request = insert("supervisionRequest", { groupId: group.id, supervisorId, projectIdea, message: message || null, status: "PENDING", rejectionReason: null, rejectionNote: null, respondedAt: null, expiresAt: daysFromNow(settings.requestExpiryDays) });
    group.status = "SEEKING_SUPERVISOR";
    touch(group.id);
    notify([supervisorId], "REQUEST_RECEIVED", "New supervision request", `"${group.name}" requested you as their supervisor`, "/supervisor/requests");
    return { request };
  },
  // Cancels a request that is still waiting
  "POST /student/requests/:id/cancel": ({ user, params }) => {
    const group = needGroup(user);
    needLeader(user, group);
    const request = one("supervisionRequest", (r) => r.id === params.id && r.groupId === group.id && r.status === "PENDING") || fail(404, "Pending request not found");
    Object.assign(request, { status: "CANCELLED", respondedAt: now() });
    return { message: "Request cancelled" };
  },

  // ---------------- Proposal ----------------

  // All versions of the proposal, newest first
  "GET /student/proposals": ({ user }) => {
    const group = viewGroup(user);
    return { proposals: sort(all("proposal", (p) => p.groupId === group.id), "-version").map(withReport) };
  },
  // Starts a new draft
  "POST /student/proposals": ({ user, body }) => {
    const group = needGroup(user), latest = latestProposal(group.id);
    if (!group.supervisorId) fail(400, "You need a supervisor before writing a proposal");
    if (!["SUPERVISOR_ASSIGNED", "PROPOSAL_SUBMITTED", "REVISION_REQUIRED"].includes(group.status)) fail(400, "Proposals can't be created at this stage");
    if (latest?.status === "DRAFT") fail(409, "You already have a draft. Edit it instead.");
    if (["SUBMITTED", "APPROVED"].includes(latest?.status)) fail(409, `Your proposal is already ${latest.status.toLowerCase()}`);
    if (String(body.abstract || "").trim().length < 50) fail(400, "Abstract should be at least 50 characters");
    const proposal = insert("proposal", { objectives: null, techStack: [], domain: null, fileUrl: null, fileName: null, fileSize: null, supervisorApproved: false, supervisorComment: null, adminComment: null, submittedAt: null, ...body, groupId: group.id, version: (latest?.version || 0) + 1, status: "DRAFT" });
    touch(group.id);
    return { proposal };
  },
  // Changes a draft
  "PATCH /student/proposals/:id": ({ user, params, body }) => {
    const { proposal } = myProposal(user, params.id);
    if (proposal.status !== "DRAFT") fail(400, "Only drafts can be edited");
    return { proposal: Object.assign(proposal, body) };
  },
  // Attaches a PDF or Word file to a draft
  "POST /student/proposals/:id/file": async ({ user, params, file }) => {
    if (!file) fail(400, "Please attach a file");
    if (!/\.(pdf|docx?)$/i.test(file.name)) fail(400, "Attach a PDF or Word document");
    const { proposal } = myProposal(user, params.id);
    if (proposal.status !== "DRAFT") fail(400, "Only drafts can be edited");
    await putFile(proposal.id, file);
    return { proposal: Object.assign(proposal, { fileUrl: "upload", fileName: file.name, fileSize: file.size }) };
  },
  "DELETE /student/proposals/:id/file": async ({ user, params }) => {
    const { proposal } = myProposal(user, params.id);
    if (proposal.status !== "DRAFT") fail(400, "Only drafts can be edited");
    if (!proposal.fileUrl) fail(404, "This proposal has no document");
    await deleteFile(proposal.id);
    Object.assign(proposal, { fileUrl: null, fileName: null, fileSize: null });
    return { message: "Document removed" };
  },
  // Submits the draft: checks originality and notifies the supervisor
  "POST /student/proposals/:id/submit": ({ user, params }) => {
    const { group, proposal } = myProposal(user, params.id);
    needLeader(user, group);
    if (proposal.status !== "DRAFT") fail(400, "Only drafts can be submitted");
    Object.assign(proposal, { status: "SUBMITTED", submittedAt: now(), supervisorApproved: false });
    Object.assign(group, { status: "PROPOSAL_SUBMITTED", projectTitle: proposal.title });
    touch(group.id);
    runOriginalityCheck(proposal);
    notify([group.supervisorId], "PROPOSAL_STATUS", "Proposal submitted", `"${group.name}" submitted their proposal: ${proposal.title}`, `/supervisor/groups/${group.id}/proposal`);
    return { proposal };
  },
  "POST /student/proposals/:id/originality-check": async ({ user, params }) => {
    await new Promise((r) => setTimeout(r, 900));
    return { report: runOriginalityCheck(myProposal(user, params.id).proposal) };
  },

  // ---------------- Results ----------------

  // Marks of the group, only after they are published
  "GET /student/results": ({ user }) => {
    const active = activeSession(user.departmentId);
    const group = (active && studentGroup(user.id, active.id)) || latestGroup(user.id) || fail(404, "You are not in a group this session");
    if (!byId("session", group.sessionId).resultsPublished) return { published: false, message: "Results have not been published yet" };
    const { results, weights } = sessionScores(group.sessionId), mine = results.find((r) => r.id === group.id);
    const marks = sort(all("evaluation", (e) => e.groupId === group.id && (!e.studentId || e.studentId === user.id)), (e) => ORDER.stage.indexOf(e.type));
    return {
      published: true, complete: mine.complete, finalScore: mine.complete ? mine.finalScore : null, rank: mine.rank, totalGroups: results.filter((r) => r.complete).length, weights, stages: mine.stages,
      evaluations: marks.map((e) => {
        const rubric = pick(byId("rubric", e.rubricId), "name criteria");
        return { ...pick(e, "type scores totalMarks comments studentId"), rubric, evaluator: pick(byId("user", e.evaluatorId), "name"), maxMarks: rubricMax(rubric?.criteria), individual: !!e.studentId };
      }),
    };
  },
};
