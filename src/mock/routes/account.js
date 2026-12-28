// Sign-in, profile, notifications, announcements, schedule and the assistant

import { all, byId, fail, insert, newId, now, omit, one, paginate, pick, remove, sort } from "../db";
import { ORDER, activeSession, departmentsFor, isOverdue, memberIds, milestonesOf, nameOf, profileOf, studentGroup, studentOf } from "../shared";
import { answerQuestion, askModel } from "../ai";
import { download, readAsDataUrl } from "../files";

// The user with profile and department, but without password and link
function fullUser(u) {
  const department = byId("department", u.departmentId);
  return {
    ...omit(u, "password", "linkToken"),
    supervisorProfile: profileOf(u.id),
    studentProfile: studentOf(u.id),
    department: department && pick(department, "id name code instituteId"),
    institute: pick(byId("institute", u.instituteId), "id name code"),
  };
}

// Finds the user of a password link
const findLink = (token) => one("user", (u) => u.linkToken && u.linkToken === token) || fail(400, "This link has expired or was already used. Ask for a new one.");

// Everything on a person's calendar
function eventsFor(user) {
  const LABEL = { MID: "Mid", FINAL: "Final" };
  const events = [];
  for (const s of all("presentationSlot")) {
    const group = byId("group", s.groupId), panel = byId("evaluationPanel", s.panelId);
    const panelists = all("panelMember", (m) => m.panelId === panel.id).map((m) => m.userId);
    const role = panelists.includes(user.id) ? "evaluating" : group.supervisorId === user.id ? "supervising" : memberIds(group.id).includes(user.id) ? "presenting" : null;
    if (!role) continue;
    events.push({
      uid: `slot-${s.id}`, kind: "presentation", role, start: s.startsAt, end: s.endsAt, location: panel.venue, groupId: group.id,
      title: role === "presenting" ? `${LABEL[panel.type]} presentation` : `${LABEL[panel.type]} presentation: ${group.name}`,
      description: `${group.projectTitle || group.name}. ${panel.name}: ${panelists.map(nameOf).join(", ")}`,
    });
  }
  for (const b of all("meetingBooking", (x) => x.status === "BOOKED")) {
    const mine = b.supervisorId === user.id;
    if (!mine && !memberIds(b.groupId).includes(user.id)) continue;
    events.push({
      uid: `booking-${b.id}`, kind: "meeting", role: mine ? "supervising" : "attending", start: b.startsAt, end: b.endsAt, location: b.location, groupId: b.groupId,
      title: mine ? `Meeting: ${byId("group", b.groupId).name}` : `Meeting with ${nameOf(b.supervisorId)}`, description: b.agenda || "",
    });
  }
  const session = user.role === "STUDENT" && activeSession(user.departmentId);
  if (session) {
    const group = studentGroup(user.id, session.id);
    const milestones = group ? milestonesOf(group) : sort(all("milestone", (m) => m.sessionId === session.id), "dueDate");
    for (const m of milestones) events.push({ uid: `milestone-${m.id}`, kind: "deadline", role: "due", title: `${m.title} due${m.extended ? " (extended)" : ""}`, start: m.dueDate, end: m.dueDate, allDay: true, groupId: group?.id });
  }
  return sort(events, "start");
}

// Turns events into a calendar file (.ics)
function calendarFile(events) {
  const stamp = (d) => new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (s) => String(s || "").replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n");
  const lines = events.flatMap((e) => [
    "BEGIN:VEVENT", `UID:${e.uid}@fyp-portal`, `DTSTAMP:${stamp(Date.now())}`,
    ...(e.allDay ? [`DTSTART;VALUE=DATE:${stamp(e.start).slice(0, 8)}`] : [`DTSTART:${stamp(e.start)}`, `DTEND:${stamp(e.end)}`]),
    `SUMMARY:${esc(e.title)}`, ...(e.location ? [`LOCATION:${esc(e.location)}`] : []), ...(e.description ? [`DESCRIPTION:${esc(e.description)}`] : []), "END:VEVENT",
  ]);
  return new Blob([["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FYP Portal//EN", ...lines, "END:VCALENDAR", ""].join("\r\n")], { type: "text/calendar" });
}

// Keeps only the rows of this user
const mine = (user) => (n) => n.userId === user.id;

export default {
  // Login: checks the password and gives a token
  "POST /auth/login": ({ body }) => {
    const user = one("user", (u) => u.email === String(body.email || "").toLowerCase().trim());
    if (!user || user.password !== body.password) fail(401, "Invalid email or password");
    if (!user.isActive) fail(403, "Your account has been deactivated. Contact your FYP coordinator.");
    user.lastLoginAt = now();
    return { token: `mock.${user.id}`, user: fullUser(user) };
  },
  // Who is signed in? Used after a page refresh
  "GET /auth/me": ({ user }) => ({ user: fullUser(user) }),
  // Change own password
  "PUT /auth/change-password": ({ user, body }) => {
    if (body.currentPassword !== user.password) fail(400, "Current password is incorrect");
    if (String(body.newPassword).length < 8) fail(400, "New password must be at least 8 characters");
    if (body.newPassword === body.currentPassword) fail(400, "Choose a password that's different from the current one");
    Object.assign(user, { password: body.newPassword, mustChangePassword: false });
    return { message: "Password changed successfully" };
  },
  "POST /auth/forgot-password": () => ({ emailed: false, message: "This portal doesn't send emails yet. Ask your FYP coordinator for a password link." }),
  // Shows whose link it is
  "POST /auth/password-link": ({ body }) => {
    const u = findLink(body.token);
    return { name: u.name, email: u.email, isNew: u.mustChangePassword };
  },
  // Saves the password; the link works only once
  "POST /auth/set-password": ({ body }) => {
    const u = findLink(body.token);
    if (String(body.password).length < 8) fail(400, "Use at least 8 characters");
    Object.assign(u, { password: body.password, mustChangePassword: false, linkToken: null });
    return { message: "Password saved", email: u.email };
  },
  "POST /auth/avatar": async ({ user, file }) => {
    user.avatarUrl = await readAsDataUrl(file || fail(400, "Choose a picture"));
    return { avatarUrl: user.avatarUrl };
  },
  "DELETE /auth/avatar": ({ user }) => {
    user.avatarUrl = null;
    return { avatarUrl: null };
  },

  // Departments this user may see
  "GET /departments": ({ user }) => {
    const departments = departmentsFor(user).map((d) => ({ ...d, institute: pick(byId("institute", d.instituteId), "name code") }));
    return { role: user.role, count: departments.length, departments };
  },

  // Notifications of this user, newest first
  "GET /notifications": ({ user, query }) => {
    const rows = sort(all("notification", (n) => mine(user)(n) && (query.unreadOnly !== "true" || !n.isRead)), "-createdAt");
    const page = paginate(rows, query);
    return { notifications: page.rows, unreadCount: all("notification", mine(user)).filter((n) => !n.isRead).length, pagination: page.pagination };
  },
  "POST /notifications/read-all": ({ user }) => {
    const unread = all("notification", mine(user)).filter((n) => !n.isRead);
    unread.forEach((n) => (n.isRead = true));
    return { updated: unread.length };
  },
  "PATCH /notifications/:id/read": ({ user, params }) => {
    const n = one("notification", (x) => x.id === params.id && x.userId === user.id) || fail(404, "Notification not found");
    n.isRead = true;
    return { ok: true };
  },
  "DELETE /notifications/:id": ({ user, params }) => {
    if (!remove("notification", (n) => n.id === params.id && n.userId === user.id)) fail(404, "Notification not found");
    return { ok: true };
  },

  // Notices that are meant for this user
  "GET /announcements": ({ user }) => {
    const departments = departmentsFor(user).map((d) => d.id);
    const rows = sort(all("announcement", (a) => !a.departmentId || departments.includes(a.departmentId)), "-createdAt").slice(0, 50);
    return { announcements: rows.map((a) => ({ ...a, author: pick(byId("user", a.authorId), "name role"), session: pick(byId("session", a.sessionId), "name"), department: pick(byId("department", a.departmentId), "code") })) };
  },
  // Published awards
  "GET /hall-of-fame": () => {
    const awards = all("award", (a) => a.isPublished).map((a) => {
      const p = byId("archivedProject", a.archivedProjectId);
      return { ...a, archivedProject: { ...pick(p, "id title abstract year batch domain techStack teamMembers supervisorName finalGrade"), department: pick(byId("department", p.departmentId), "name code") } };
    });
    return { awards: sort(awards, (a) => -a.archivedProject.year, (a) => ORDER.award.indexOf(a.type), "position") };
  },

  "GET /schedule/mine": ({ user }) => ({ events: eventsFor(user) }),
  "GET /calendar.ics": ({ user }) => download(calendarFile(eventsFor(user)), "fyp-calendar.ics"),

  // Earlier chat with the assistant
  "GET /chatbot/history": ({ user }) => ({ messages: sort(all("chatbotMessage", mine(user)), "createdAt").slice(0, 100) }),
  "DELETE /chatbot/history": ({ user }) => {
    remove("chatbotMessage", mine(user));
    return { ok: true };
  },
  // Question to the assistant: tries Gemini first, then the sample answers
  "POST /chatbot": async ({ user, body }) => {
    const session = user.departmentId && activeSession(user.departmentId);
    const group = session && user.role === "STUDENT" ? studentGroup(user.id, session.id) : null;
    const dates = !session ? [] : group ? milestonesOf(group) : sort(all("milestone", (m) => m.sessionId === session.id), "dueDate");
    // What the assistant may know about this user
    const facts = {
      user, group,
      milestones: dates.filter((m) => m.dueDate >= now()),
      tasks: sort(all("task", (t) => t.assigneeId === user.id && (["TODO", "IN_PROGRESS"].includes(t.status) || isOverdue(t))), "dueDate"),
    };
    const history = sort(all("chatbotMessage", mine(user)), "createdAt").slice(-10);
    const { answer, sources } = (await askModel(body.message, history, facts)) || answerQuestion(body.message, facts);
    const at = Date.now();
    insert("chatbotMessage", { userId: user.id, role: "user", content: body.message, sources: null, createdAt: new Date(at).toISOString() });
    insert("chatbotMessage", { userId: user.id, role: "assistant", content: answer, sources, createdAt: new Date(at + 1).toISOString() });
    return { answer, sources };
  },
};

// A one-time "choose your password" link, as the coordinator sends it
export function passwordLink(user) {
  user.linkToken = newId() + newId();
  return `${window.location.origin}/set-password#${user.linkToken}`;
}
