// The shared project workspace: tasks, submissions, meetings, chat and more

import { all, byId, count, endOfDay, fail, insert, now, one, pick, remove, sort } from "../db";
import { ORDER, coordinatorIds, departmentsFor, healthOf, isOverdue, latestProposal, memberIds, membersOf, milestonesOf, nameOf, notify, overdueTasks, studentBrief, supervisorBrief, touch, updateProgress, userBrief } from "../shared";
import { summarizeMeeting } from "../ai";
import { download, makePdf } from "../files";
import { getFile, putFile } from "../fileStore";
import { requestView } from "./supervisor";
import { withReport } from "./student";

// Who may use a request: the team, or everyone who may look
const TEAM = ["member", "supervisor"];
const VIEWERS = [...TEAM, "admin"];
const LEADERS = ["RECTOR", "DEAN", "HOD"]; // they can look, and the head of department can suggest
const LOST = "This file isn't stored in this browser. Upload it again.";

// Who is this person in the group? Wraps a handler and adds { group, access }.
function route(allowed, handler) {
  return (ctx) => {
    const { user, params } = ctx;
    const group = byId("group", params.groupId) || fail(404, "Group not found");
    let access = null;
    if (memberIds(group.id).includes(user.id)) access = "member";
    else if (group.supervisorId === user.id) access = "supervisor";
    else if (user.role === "SUPER_ADMIN" || (user.role === "DEPT_ADMIN" && user.departmentId === group.departmentId)) access = "admin";
    else if (all("panelGroup", (p) => p.groupId === group.id).some((p) => one("panelMember", (m) => m.panelId === p.panelId && m.userId === user.id))) access = "panel";
    else if (LEADERS.includes(user.role) && departmentsFor(user).some((d) => d.id === group.departmentId)) access = "leader";
    if (!access) fail(404, "Group not found");
    if (!allowed.includes(access)) fail(403, "You do not have permission to do this in this group");
    return handler({ ...ctx, group, access, link: (tab) => `/workspace/${group.id}/${tab}` });
  };
}
const ANYONE = [...VIEWERS, "panel", "leader"];
// Like route(), but an archived project can't be changed
const editing = (allowed, handler) =>
  route(allowed, (ctx) => (ctx.group.status === "ARCHIVED" ? fail(409, "This project is archived, so it can't be changed") : handler(ctx)));

// Finds a row and checks that it belongs to this group
const inGroup = (table, ctx, message) => one(table, (r) => r.id === ctx.params.id && r.groupId === ctx.group.id) || fail(404, message);
const title = (table, id) => pick(byId(table, id), "title");
// Date and time in Pakistan
const when = (d) => new Date(d).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Karachi" });

// Free meeting times from the supervisor's weekly office hours, for the next two weeks
function openSlots(supervisorId) {
  const MIN = 60000, DAY = 1440 * MIN, minutes = (t) => t.split(":").reduce((h, m) => Number(h) * 60 + Number(m));
  const onPanels = all("panelMember", (m) => m.userId === supervisorId).map((m) => m.panelId);
  const busy = [...all("meetingBooking", (b) => b.supervisorId === supervisorId && b.status === "BOOKED"), ...all("presentationSlot", (s) => onPanels.includes(s.panelId))];
  const slots = [];
  for (const h of all("officeHour", (x) => x.supervisorId === supervisorId)) {
    const local = new Date(Date.now() - h.tzOffsetMinutes * MIN), midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
    for (let k = 0; k <= 14; k++) {
      const day = midnight + k * DAY;
      if (new Date(day).getUTCDay() !== h.weekday) continue;
      for (let t = minutes(h.startTime); t + h.slotMinutes <= minutes(h.endTime); t += h.slotMinutes) {
        const start = day + (t + h.tzOffsetMinutes) * MIN;
        const slot = { startsAt: new Date(start).toISOString(), endsAt: new Date(start + h.slotMinutes * MIN).toISOString(), location: h.location };
        if (start >= Date.now() + 60 * MIN && !busy.some((b) => slot.startsAt < b.endsAt && slot.endsAt > b.startsAt)) slots.push(slot);
      }
    }
  }
  return sort(slots, "startsAt");
}

// A suggestion with the names of its people
const suggestionView = (s) => ({ ...s, author: userBrief(s.authorId, "id name avatarUrl"), doneBy: userBrief(s.doneById, "id name") });
// A task deadline lasts until the end of the day
const taskFields = (body) => ({ ...body, ...(body.dueDate !== undefined && { dueDate: endOfDay(body.dueDate) }) });

export default {
  // Everything the header and the overview of the workspace need
  "GET /groups/:groupId": route(ANYONE, ({ group, access }) => {
    const proposal = latestProposal(group.id);
    const department = byId("department", group.departmentId);
    return {
      group: {
        ...group,
        session: pick(byId("session", group.sessionId), "id name resultsPublished"),
        department: pick(department, "id name code"),
        supervisor: supervisorBrief(group.supervisorId, "designation"),
        members: membersOf(group.id).map((m) => ({ ...m, user: studentBrief(m.userId, "rollNumber") })),
      },
      latestProposal: proposal && withReport(proposal),
      milestones: sort(milestonesOf(group), "order"),
      overdueTasks: overdueTasks(group.id),
      openSuggestions: access === "panel" ? 0 : count("suggestion", (s) => s.groupId === group.id && !s.doneAt),
      statusColor: healthOf(group),
      myAccess: access,
    };
  }),
  // Latest events of the group, newest first
  "GET /groups/:groupId/activity": route(ANYONE, ({ group }) => {
    const rows = (table, key) => sort(all(table, (r) => r.groupId === group.id && r[key]), `-${key}`).slice(0, 20);
    const tasks = rows("task", "createdAt");
    const items = [
      ...tasks.map((t) => ({ type: "task", date: t.createdAt, text: `${nameOf(t.createdById)} created task "${t.title}"` })),
      ...tasks.filter((t) => t.completedAt).map((t) => ({ type: "task_done", date: t.completedAt, text: `Task completed: "${t.title}"` })),
      ...rows("submission", "submittedAt").map((s) => ({ type: "submission", date: s.submittedAt, text: `${nameOf(s.submittedById)} submitted ${(title("milestone", s.milestoneId) || title("task", s.taskId))?.title} (v${s.version})` })),
      ...rows("meetingLog", "createdAt").map((m) => ({ type: "meeting", date: m.createdAt, text: `${nameOf(m.createdById)} logged a meeting (${m.status.toLowerCase()})` })),
      ...rows("commitRecord", "committedAt").map((c) => ({ type: "commit", date: c.committedAt, text: `${c.authorUsername} committed: ${c.message}` })),
      ...rows("proposal", "submittedAt").slice(0, 5).map((p) => ({ type: "proposal", date: p.submittedAt, text: `Proposal v${p.version} submitted: "${p.title}"` })),
    ];
    return { activity: sort(items, "-date").slice(0, 50) };
  }),

  // ---------------- Tasks ----------------

  // Tasks in the order of the columns
  "GET /groups/:groupId/tasks": route(ANYONE, ({ group, query }) => ({
    tasks: sort(all("task", (t) => t.groupId === group.id && (!query.status || t.status === query.status)), (t) => ORDER.task.indexOf(t.status), "dueDate", "-createdAt").map((t) => ({
      ...t, assignee: userBrief(t.assigneeId), createdBy: userBrief(t.createdById), milestone: pick(byId("milestone", t.milestoneId), "id title"),
      _count: { submissions: count("submission", (s) => s.taskId === t.id) }, isOverdue: isOverdue(t),
    })),
  })),
  // New task; the person who has to do it is notified
  "POST /groups/:groupId/tasks": editing(TEAM, ({ user, group, body, link }) => {
    const task = insert("task", { description: null, dueDate: null, assigneeId: null, milestoneId: null, ...taskFields(body), status: "TODO", completedAt: null, verifiedAt: null, groupId: group.id, createdById: user.id });
    touch(group.id);
    updateProgress(group.id);
    if (task.assigneeId !== user.id) notify([task.assigneeId], "TASK_ASSIGNED", "New task assigned", `${user.name} assigned you: ${task.title}`, link("tasks"));
    return { task: { ...task, assignee: userBrief(task.assigneeId) } };
  }),
  // Changes a task. Only the supervisor can verify it.
  "PATCH /groups/:groupId/tasks/:id": editing(TEAM, (ctx) => {
    const { user, group, access, body, link } = ctx, task = inGroup("task", ctx, "Task not found"), before = { ...task };
    if (access !== "supervisor") {
      if (body.status === "VERIFIED") fail(403, "Only the supervisor can verify tasks");
      if (task.status === "VERIFIED") fail(403, "Verified tasks can only be changed by the supervisor");
      if (body.status && task.assigneeId && task.assigneeId !== user.id) fail(403, "You can only update the status of your own tasks");
      if (Object.keys(body).some((k) => k !== "status") && task.createdById !== user.id) fail(403, "Only the person who created this task (or the supervisor) can edit it");
    }
    Object.assign(task, taskFields(body));
    if (["TODO", "IN_PROGRESS"].includes(body.status)) task.completedAt = task.verifiedAt = null;
    if (["DONE", "VERIFIED"].includes(body.status)) task.completedAt ||= now();
    if (body.status === "VERIFIED") task.verifiedAt = now();
    touch(group.id);
    updateProgress(group.id);
    if (body.assigneeId && body.assigneeId !== before.assigneeId && body.assigneeId !== user.id) notify([body.assigneeId], "TASK_ASSIGNED", "Task assigned to you", task.title, link("tasks"));
    if (body.status === "DONE" && before.status !== "DONE") notify([group.supervisorId], "SYSTEM", "Task ready to verify", `${user.name} completed: ${task.title}`, link("tasks"));
    return { task: { ...task, assignee: userBrief(task.assigneeId) } };
  }),
  // Deletes a task without submissions
  "DELETE /groups/:groupId/tasks/:id": editing(TEAM, (ctx) => {
    const task = inGroup("task", ctx, "Task not found");
    if (ctx.access !== "supervisor" && task.createdById !== ctx.user.id) fail(403, "Only the creator or the supervisor can delete this task");
    if (count("submission", (s) => s.taskId === task.id)) fail(409, "This task has submissions and can't be deleted");
    remove("task", (t) => t.id === task.id);
    remove("changeRequest", (r) => r.taskId === task.id);
    updateProgress(ctx.group.id);
    return { message: "Task deleted" };
  }),

  // ---------------- Submissions ----------------

  "GET /groups/:groupId/submissions": route(ANYONE, ({ group }) => ({
    submissions: sort(all("submission", (s) => s.groupId === group.id), "-submittedAt").map((s) => ({ ...s, submittedBy: userBrief(s.submittedById), milestone: pick(byId("milestone", s.milestoneId), "id title dueDate"), task: pick(byId("task", s.taskId), "id title") })),
  })),
  // Uploads a file as a new version, and marks it as late after the deadline
  "POST /groups/:groupId/submissions": editing(["member"], async ({ user, group, body, file, link }) => {
    if (!file) fail(400, "Please attach a file");
    const taskId = body.taskId || null, milestoneId = body.milestoneId || null;
    if (!taskId && !milestoneId) fail(400, "Choose a milestone or task for this submission");
    const due = milestoneId ? milestonesOf(group).find((m) => m.id === milestoneId)?.dueDate : byId("task", taskId)?.dueDate;
    const same = (s) => s.groupId === group.id && (milestoneId ? s.milestoneId === milestoneId : s.taskId === taskId);
    const s = insert("submission", { groupId: group.id, submittedById: user.id, taskId, milestoneId, fileUrl: "upload", fileName: file.name, fileSize: file.size, version: count("submission", same) + 1, status: "SUBMITTED", feedback: null, isLate: !!due && now() > due, submittedAt: now() });
    await putFile(s.id, file);
    touch(group.id);
    const label = (title("milestone", milestoneId) || title("task", taskId)).title;
    notify([group.supervisorId], "SUBMISSION_RECEIVED", "New submission", `${user.name} submitted ${label} (version ${s.version})${s.isLate ? " — late" : ""}`, link("submissions"));
    return { submission: { ...s, milestone: title("milestone", milestoneId), task: title("task", taskId) } };
  }),
  "GET /groups/:groupId/proposals/:id/file": route(ANYONE, async (ctx) => {
    const p = inGroup("proposal", ctx, "This proposal has no document");
    if (!p.fileUrl) fail(404, "This proposal has no document");
    return download((await getFile(p.id)) || fail(404, LOST), p.fileName);
  }),
  // Downloads a file; the sample data gets a small PDF
  "GET /groups/:groupId/submissions/:id/file": route(ANYONE, async (ctx) => {
    const s = inGroup("submission", ctx, "Submission not found");
    if (s.fileUrl === "upload") return download((await getFile(s.id)) || fail(404, LOST), s.fileName);
    return download(makePdf([s.fileName, `Group: ${ctx.group.name}`, `Submitted by: ${nameOf(s.submittedById)}`, "Sample file for the demo version of the FYP Portal."]), s.fileName);
  }),
  // The supervisor accepts a file or asks for changes
  "PATCH /groups/:groupId/submissions/:id/review": editing(["supervisor"], (ctx) => {
    const { group, body, link } = ctx, s = inGroup("submission", ctx, "Submission not found");
    Object.assign(s, { status: body.status, feedback: body.feedback || null });
    updateProgress(group.id);
    const label = (title("milestone", s.milestoneId) || title("task", s.taskId)).title, ok = body.status === "ACCEPTED";
    notify(memberIds(group.id), "FEEDBACK_GIVEN", ok ? "Submission accepted" : "Revision requested", `${label}: ${body.feedback || (ok ? "Accepted by your supervisor" : "Please revise and resubmit")}`, link("submissions"));
    return { submission: s };
  }),

  // ---------------- Meetings ----------------

  "GET /groups/:groupId/meetings": route(VIEWERS, ({ group }) => ({ meetings: sort(all("meetingLog", (m) => m.groupId === group.id), "-meetingDate").map((m) => ({ ...m, createdBy: userBrief(m.createdById) })) })),
  // Saves a meeting log
  "POST /groups/:groupId/meetings": editing(["member"], ({ user, group, body, link }) => {
    const meetingDate = new Date(body.meetingDate).toISOString();
    if (meetingDate > now()) fail(400, "Meeting date can't be in the future");
    const meeting = insert("meetingLog", { nextSteps: null, ...body, meetingDate, aiSummary: null, status: "PENDING", supervisorComment: null, groupId: group.id, createdById: user.id });
    touch(group.id);
    notify([group.supervisorId], "MEETING_LOGGED", "Meeting log submitted", `${user.name} logged the meeting on ${new Date(meetingDate).toDateString()}`, link("meetings"));
    return { meeting };
  }),
  // The supervisor approves or rejects a log
  "PATCH /groups/:groupId/meetings/:id/review": editing(["supervisor"], (ctx) => {
    const m = inGroup("meetingLog", ctx, "Meeting log not found"), ok = ctx.body.status === "APPROVED";
    Object.assign(m, { status: ctx.body.status, supervisorComment: ctx.body.comment || null });
    notify(memberIds(ctx.group.id), "MEETING_APPROVED", ok ? "Meeting log approved" : "Meeting log rejected", `Meeting on ${new Date(m.meetingDate).toDateString()}${m.supervisorComment ? `: ${m.supervisorComment}` : ""}`, ctx.link("meetings"));
    return { meeting: m };
  }),
  // Summary of a meeting; can also make tasks from the next steps
  "POST /groups/:groupId/meetings/:id/ai-summary": editing(TEAM, async (ctx) => {
    const { user, group, body } = ctx, m = inGroup("meetingLog", ctx, "Meeting log not found");
    await new Promise((r) => setTimeout(r, 900));
    const { summary, actionItems } = summarizeMeeting(m, memberIds(group.id).map((id) => byId("user", id)));
    m.aiSummary = summary;
    const createdTasks = body.createTasks
      ? actionItems.map((a) => insert("task", { groupId: group.id, createdById: user.id, title: a.title, description: null, milestoneId: null, assigneeId: a.assigneeId, dueDate: endOfDay(a.dueDate), status: "TODO", completedAt: null, verifiedAt: null }))
      : [];
    updateProgress(group.id);
    return { summary, actionItems, createdTasks };
  }),
  // Free times of the supervisor
  "GET /groups/:groupId/booking-slots": route(["member"], ({ group }) => {
    if (!group.supervisorId) fail(400, "Your group has no supervisor yet");
    return { slots: openSlots(group.supervisorId), hasOfficeHours: count("officeHour", (h) => h.supervisorId === group.supervisorId) > 0 };
  }),
  "GET /groups/:groupId/bookings": route(VIEWERS, ({ group }) => ({
    bookings: sort(all("meetingBooking", (b) => b.groupId === group.id), "-startsAt").slice(0, 30).map((b) => ({ ...b, createdBy: { name: nameOf(b.createdById) }, supervisor: { name: nameOf(b.supervisorId) } })),
  })),
  // Books a free time; at most two coming meetings
  "POST /groups/:groupId/bookings": editing(["member"], ({ user, group, body }) => {
    if (!group.supervisorId) fail(400, "Your group has no supervisor yet");
    const slot = openSlots(group.supervisorId).find((s) => s.startsAt === new Date(body.startsAt).toISOString()) || fail(409, "That slot is no longer available. Pick another time.");
    if (count("meetingBooking", (b) => b.groupId === group.id && b.status === "BOOKED" && b.startsAt >= now()) >= 2) fail(400, "Your group already has 2 upcoming meetings. Cancel one to book another.");
    const booking = insert("meetingBooking", { groupId: group.id, supervisorId: group.supervisorId, createdById: user.id, ...slot, agenda: body.agenda || null, status: "BOOKED", remindedAt: null });
    notify([group.supervisorId, ...memberIds(group.id)].filter((id) => id !== user.id), "MEETING_BOOKED", "Meeting booked", `${group.name} booked ${when(booking.startsAt)}${booking.location ? ` in ${booking.location}` : ""}`, "/schedule");
    return { booking };
  }),
  "POST /groups/:groupId/bookings/:id/cancel": route(TEAM, (ctx) => {
    const b = inGroup("meetingBooking", ctx, "Booking not found");
    if (b.startsAt < now()) fail(400, "This meeting has already started");
    b.status = "CANCELLED";
    notify([b.supervisorId, ...memberIds(ctx.group.id)].filter((id) => id !== ctx.user.id), "MEETING_CANCELLED", "Meeting cancelled", `${ctx.user.name} cancelled the meeting on ${when(b.startsAt)}`, "/schedule");
    return { message: "Meeting cancelled" };
  }),

  // ---------------- Chat ----------------

  // Chat messages, 50 at a time, and the number of unread ones
  "GET /groups/:groupId/messages": route(TEAM, ({ user, group, access, query }) => {
    const limit = Number(query.limit) || 50, list = all("message", (m) => m.groupId === group.id);
    const messages = sort(list.filter((m) => !query.before || m.createdAt < query.before), "-createdAt").slice(0, limit).reverse();
    const readAt = membersOf(group.id).find((m) => m.userId === user.id)?.lastReadAt;
    return {
      messages: messages.map((m) => ({ ...m, sender: userBrief(m.senderId) })),
      unreadCount: access === "member" ? list.filter((m) => m.senderId !== user.id && (!readAt || m.createdAt > readAt)).length : 0,
      hasMore: messages.length === limit,
    };
  }),
  "POST /groups/:groupId/messages": editing(TEAM, ({ user, group, body }) => {
    const message = insert("message", { groupId: group.id, senderId: user.id, content: body.content, attachmentUrl: null });
    touch(group.id);
    return { message: { ...message, sender: userBrief(user.id) } };
  }),
  // Remembers when the student last read the chat
  "POST /groups/:groupId/messages/read": route(["member"], ({ user, group }) => {
    membersOf(group.id).find((m) => m.userId === user.id).lastReadAt = now();
    return { ok: true };
  }),

  // ---------------- Contribution, GitHub, notes ----------------

  // Work of each member. Share = finished tasks and commits of the member / those of the group.
  "GET /groups/:groupId/contribution": route(ANYONE, ({ group }) => {
    const mine = (table, key, id) => all(table, (r) => r.groupId === group.id && r[key] === id);
    const members = membersOf(group.id).map(({ userId }) => {
      const tasks = mine("task", "assigneeId", userId), done = tasks.filter((t) => ["DONE", "VERIFIED"].includes(t.status));
      const onTime = done.filter((t) => !t.dueDate || (t.completedAt && t.completedAt <= t.dueDate)).length;
      return {
        user: userBrief(userId, "id name avatarUrl githubUsername"),
        tasks: { assigned: tasks.length, completed: done.length, verified: tasks.filter((t) => t.status === "VERIFIED").length, onTime, late: done.length - onTime, overdue: tasks.filter(isOverdue).length },
        submissions: mine("submission", "submittedById", userId).length,
        commits: mine("commitRecord", "userId", userId).length,
        messages: mine("message", "senderId", userId).length,
        meetingsLogged: mine("meetingLog", "createdById", userId).length,
      };
    });
    const total = members.reduce((s, m) => s + m.tasks.completed + m.commits, 0);
    return { members: members.map((m) => ({ ...m, sharePercent: total ? Math.round(((m.tasks.completed + m.commits) / total) * 100) : 0 })) };
  }),
  "GET /groups/:groupId/commits": route(ANYONE, ({ group }) => ({ githubRepoUrl: group.githubRepoUrl, commits: sort(all("commitRecord", (c) => c.groupId === group.id), "-committedAt").slice(0, 50).map((c) => ({ ...c, user: userBrief(c.userId, "id name") })) })),
  // The demo has no GitHub connection, so this only counts the saved commits
  "POST /groups/:groupId/commits/sync": editing(TEAM, ({ group }) => {
    if (!group.githubRepoUrl) fail(400, "Add your GitHub repository link first");
    const fetched = count("commitRecord", (c) => c.groupId === group.id);
    return { message: `Synced ${fetched} commits (0 new)`, fetched, added: 0 };
  }),
  // Private notes of the supervisor
  "GET /groups/:groupId/notes": route(["supervisor"], ({ user, group }) => ({ notes: sort(all("privateNote", (n) => n.groupId === group.id && n.supervisorId === user.id), "-createdAt") })),
  "POST /groups/:groupId/notes": editing(["supervisor"], ({ user, group, body }) => ({ note: insert("privateNote", { groupId: group.id, supervisorId: user.id, content: body.content }) })),
  "DELETE /groups/:groupId/notes/:id": editing(["supervisor"], (ctx) => {
    const note = inGroup("privateNote", ctx, "Note not found");
    remove("privateNote", (n) => n.id === note.id);
    return { message: "Note deleted" };
  }),

  // ---------------- Suggestions from the head of department ----------------

  "GET /groups/:groupId/suggestions": route([...VIEWERS, "leader"], ({ group }) => ({ suggestions: sort(all("suggestion", (s) => s.groupId === group.id), "-createdAt").map(suggestionView) })),
  // New suggestion, only from the head of department
  "POST /groups/:groupId/suggestions": editing(["leader"], ({ user, group, body, link }) => {
    if (user.role !== "HOD") fail(403, "Only the head of department can add suggestions");
    const s = insert("suggestion", { groupId: group.id, authorId: user.id, content: body.content.trim(), doneAt: null, doneById: null });
    const short = s.content.length > 160 ? `${s.content.slice(0, 157)}...` : s.content;
    notify([...memberIds(group.id), group.supervisorId], "FEEDBACK_GIVEN", "New suggestion from the head of department", `${group.projectTitle || group.name}: ${short}`, link("suggestions"));
    return { suggestion: suggestionView(s) };
  }),
  // Marks a suggestion as done, or opens it again
  "PATCH /groups/:groupId/suggestions/:id": editing(TEAM, (ctx) => {
    const { user, group, body, link } = ctx, s = inGroup("suggestion", ctx, "Suggestion not found");
    if (body.done && !s.doneAt) {
      Object.assign(s, { doneAt: now(), doneById: user.id });
      notify([s.authorId], "FEEDBACK_GIVEN", "Your suggestion was marked as done", `${user.name} marked it for ${group.projectTitle || group.name}`, link("suggestions"));
    } else if (!body.done) Object.assign(s, { doneAt: null, doneById: null });
    return { suggestion: suggestionView(s) };
  }),
  "DELETE /groups/:groupId/suggestions/:id": editing(["leader"], (ctx) => {
    const s = inGroup("suggestion", ctx, "Suggestion not found");
    if (s.authorId !== ctx.user.id) fail(403, "You can only delete your own suggestions");
    remove("suggestion", (r) => r.id === s.id);
    return { message: "Suggestion deleted" };
  }),

  // ---------------- Formal requests ----------------

  "GET /groups/:groupId/requests": route(VIEWERS, ({ user, group }) => ({ requests: sort(all("changeRequest", (r) => r.groupId === group.id), "-createdAt").map((r) => requestView(user, r)) })),
  // New formal request; each type has its own checks
  "POST /groups/:groupId/requests": editing(["member"], ({ user, group, body, link }) => {
    const { type, reason } = body, row = { milestoneId: null, taskId: null, requestedDate: null, targetUserId: null };
    if (type === "DEADLINE_EXTENSION") {
      if (!!body.milestoneId === !!body.taskId) fail(400, "Choose either a milestone or a task to extend");
      if (!body.requestedDate) fail(400, "Choose the new date you're asking for");
      row.requestedDate = endOfDay(body.requestedDate);
      if (row.requestedDate <= now()) fail(400, "The new date must be in the future");
      if (body.taskId) row.taskId = body.taskId;
      else row.milestoneId = body.milestoneId;
      const current = row.taskId ? byId("task", row.taskId).dueDate : milestonesOf(group).find((m) => m.id === row.milestoneId).dueDate;
      if (current && row.requestedDate <= current) fail(400, "The new date must be after the current deadline");
    }
    if (type === "MEMBER_CHANGE") {
      if (!memberIds(group.id).includes(body.targetUserId)) fail(400, "Choose a member of your group");
      if (memberIds(group.id).length <= 1) fail(400, "A group must keep at least one member");
      row.targetUserId = body.targetUserId;
    }
    if (type === "SUPERVISOR_CHANGE" && !group.supervisorId) fail(400, "Your group has no supervisor to change");
    if (one("changeRequest", (r) => r.groupId === group.id && r.type === type && r.status === "PENDING" && ["milestoneId", "taskId", "targetUserId"].every((k) => r[k] === row[k]))) fail(409, "There's already a pending request for this");
    const r = insert("changeRequest", { groupId: group.id, requesterId: user.id, type, reason, ...row, status: "PENDING", decidedById: null, decisionNote: null, decidedAt: null });
    notify(row.taskId ? [group.supervisorId] : coordinatorIds(group.departmentId), "CHANGE_REQUEST", "New formal request", `${group.name}: ${reason.slice(0, 160)}`, row.taskId ? link("requests") : "/admin/requests");
    return { request: requestView(user, r) };
  }),
  // Cancels a request that is still waiting
  "POST /groups/:groupId/requests/:id/cancel": route(["member"], (ctx) => {
    const r = inGroup("changeRequest", ctx, "Pending request not found");
    if (r.status !== "PENDING") fail(404, "Pending request not found");
    if (r.requesterId !== ctx.user.id) fail(403, "Only the person who made the request can cancel it");
    r.status = "CANCELLED";
    return { message: "Request cancelled" };
  }),
};
