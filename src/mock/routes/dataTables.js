// The coordinator's data explorer: which columns each table shows and how to fill them

import { byId, count, pick } from "../db";
import { nameOf, profileOf, studentOf } from "../shared";

// Short helpers for the rows below
const group = (r) => byId("group", r.groupId);
const groupName = (r) => group(r)?.name ?? "";
const code = (r) => byId("department", r.departmentId)?.code || "";
const ofGroup = (r, dep) => group(r)?.departmentId === dep;
const own = (r, dep) => r.departmentId === dep;
// "key|Label|type" for each column
const cols = (...list) => list.map((c) => { const [key, label, type] = c.split("|"); return { key, label, ...(type && { type }) }; });

// Each table: its columns, who may see a row, search and order
export const DATASETS = {
  users: {
    label: "People", description: "Students, supervisors, coordinators and leadership accounts", table: "user", scope: own, order: ["name"], search: ["name", "email"],
    filter: { field: "role", label: "Role", options: ["STUDENT", "SUPERVISOR", "DEPT_ADMIN", "SUPER_ADMIN", "RECTOR", "DEAN", "HOD"] },
    columns: cols("name|Name", "email|Email", "role|Role|status", "detail|Roll no. / designation", "department|Dept", "isActive|Active|bool", "lastLoginAt|Last login|date"),
    row: (u) => ({ department: code(u), detail: studentOf(u.id)?.rollNumber || profileOf(u.id)?.designation || "" }),
  },
  groups: {
    label: "Groups", description: "Project groups with progress, supervisor and AI risk", table: "group", scope: own, order: ["name"], search: ["name", "projectTitle", "supervisor"],
    filter: { field: "status", label: "Status", options: ["FORMING", "SEEKING_SUPERVISOR", "SUPERVISOR_ASSIGNED", "PROPOSAL_SUBMITTED", "REVISION_REQUIRED", "IN_DEVELOPMENT", "MID_EVALUATION", "FINAL_EVALUATION", "COMPLETED", "ARCHIVED"] },
    columns: cols("name|Group", "projectTitle|Project", "status|Status|status", "supervisor|Supervisor", "members|Members|number", "progress|Progress|percent", "riskScore|AI risk|risk", "session|Session", "lastActivityAt|Last activity|date"),
    row: (g) => ({ session: byId("session", g.sessionId).name, supervisor: nameOf(g.supervisorId) ?? "", members: count("groupMember", (m) => m.groupId === g.id) }),
  },
  proposals: {
    label: "Proposals", description: "Every proposal version and its review status", table: "proposal", scope: ofGroup, order: ["-createdAt"], search: ["title", "group"],
    filter: { field: "status", label: "Status", options: ["DRAFT", "SUBMITTED", "REVISION_REQUIRED", "APPROVED", "REJECTED"] },
    columns: cols("title|Title", "group|Group", "version|Version|number", "domain|Domain", "status|Status|status", "supervisorApproved|Supervisor OK|bool", "submittedAt|Submitted|date"),
    row: (p) => ({ group: groupName(p) }),
  },
  requests: {
    label: "Supervision requests", description: "Requests from groups to supervisors", table: "supervisionRequest", scope: ofGroup, order: ["-createdAt"], search: ["projectIdea", "group", "supervisor"],
    filter: { field: "status", label: "Status", options: ["PENDING", "ACCEPTED", "REJECTED", "EXPIRED", "CANCELLED"] },
    columns: cols("group|Group", "supervisor|Supervisor", "projectIdea|Idea", "status|Status|status", "createdAt|Sent|date", "respondedAt|Answered|date"),
    row: (r) => ({ group: groupName(r), supervisor: nameOf(r.supervisorId) }),
  },
  tasks: {
    label: "Tasks", description: "Tasks assigned inside project workspaces", table: "task", scope: ofGroup, order: ["-createdAt"], search: ["title", "group", "assignee"],
    filter: { field: "status", label: "Status", options: ["TODO", "IN_PROGRESS", "DONE", "VERIFIED"] },
    columns: cols("title|Task", "group|Group", "assignee|Assigned to", "status|Status|status", "dueDate|Due|date", "completedAt|Completed|date"),
    row: (t) => ({ group: groupName(t), assignee: nameOf(t.assigneeId) ?? "" }),
  },
  submissions: {
    label: "Submissions", description: "Documents submitted for milestones and tasks", table: "submission", scope: ofGroup, order: ["-submittedAt"], search: ["fileName", "group", "submittedBy"],
    filter: { field: "status", label: "Status", options: ["SUBMITTED", "REVISION_REQUESTED", "ACCEPTED"] },
    columns: cols("fileName|File", "milestone|Milestone", "group|Group", "submittedBy|Submitted by", "status|Status|status", "isLate|Late|bool", "submittedAt|Date|date"),
    row: (s) => ({ group: groupName(s), submittedBy: nameOf(s.submittedById), milestone: byId("milestone", s.milestoneId)?.title || "" }),
  },
  meetings: {
    label: "Meeting logs", description: "Supervisor meetings logged by groups", table: "meetingLog", scope: ofGroup, order: ["-meetingDate"], search: ["discussion", "group"],
    filter: { field: "status", label: "Status", options: ["PENDING", "APPROVED", "REJECTED"] },
    columns: cols("meetingDate|Date|date", "group|Group", "discussion|Discussed", "createdBy|Logged by", "status|Status|status", "hasSummary|AI summary|bool"),
    row: (m) => ({ group: groupName(m), createdBy: nameOf(m.createdById), hasSummary: !!m.aiSummary }),
  },
  evaluations: {
    label: "Evaluations", description: "Marks given by panels and supervisors", table: "evaluation", scope: ofGroup, order: ["-createdAt"], search: ["group", "evaluator", "student"],
    filter: { field: "type", label: "Stage", options: ["INTERNAL", "MID", "FINAL"] },
    columns: cols("group|Group", "student|Student", "type|Stage|status", "totalMarks|Marks|number", "evaluator|Evaluator", "createdAt|Date|date"),
    row: (e) => ({ group: groupName(e), evaluator: nameOf(e.evaluatorId), student: nameOf(e.studentId) || "Whole group" }),
  },
  sessions: {
    label: "Sessions", description: "FYP batches and their dates", table: "session", scope: own, order: ["-startDate"], search: ["name"],
    filter: { field: "status", label: "Status", options: ["UPCOMING", "ACTIVE", "CLOSED"] },
    columns: cols("name|Session", "department|Dept", "status|Status|status", "groups|Groups|number", "startDate|Starts|date", "endDate|Ends|date"),
    row: (s) => ({ department: code(s), groups: count("group", (g) => g.sessionId === s.id) }),
  },
  archive: {
    label: "Project archive", description: "Completed projects from past years", table: "archivedProject", scope: own, order: ["-year", "title"], search: ["title", "supervisorName", "domain"],
    columns: cols("title|Title", "year|Year|number", "domain|Domain", "supervisorName|Supervisor", "techStack|Technologies", "finalGrade|Grade|number", "department|Dept"),
    row: (a) => ({ department: code(a), techStack: a.techStack.join(", ") }),
  },
  departments: {
    label: "Departments", description: "Institutes and departments", table: "department", scope: (r, dep) => r.id === dep, order: ["name"], search: ["name", "code"],
    columns: cols("name|Department", "code|Code", "institute|Institute", "users|People|number", "groups|Groups|number"),
    row: (d) => { const i = byId("institute", d.instituteId); return { institute: `${i.name} (${i.code})`, users: count("user", (u) => u.departmentId === d.id), groups: count("group", (g) => g.departmentId === d.id) }; },
  },
};

// One row with only the columns that are shown
export const flatten = (ds, r) => pick({ ...r, ...ds.row(r) }, ["id", ...ds.columns.map((c) => c.key)].join(" "));
