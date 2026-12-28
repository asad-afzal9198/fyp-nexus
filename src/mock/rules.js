// The form checks the backend makes before saving, with the same messages

// Each check returns null when the value is fine, or a message when it isn't
const long = (field, min, message) => (b) => (b[field] === undefined || String(b[field]).trim().length >= min ? null : message);
const required = (field, label) => (b) => (String(b[field] ?? "").trim() ? null : `${label} is required`);
const email = (b) => (b.email === undefined || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email.trim()) ? null : "Invalid email");
const code = (b) => (/^[A-Za-z0-9]{2,10}$/.test(String(b.code || "").trim()) ? null : "Code must be 2 to 10 letters and numbers");
const abstract = long("abstract", 50, "Abstract should be at least 50 characters");
const features = (b) => (b.features === undefined || b.features.length ? null : "Add at least one feature");
const name = long("name", 2, "Name is too short");

// Which checks run for which request
const RULES = {
  "POST /student/group": [required("name", "Group name")],
  "POST /student/requests": [required("projectIdea", "Project idea")],
  "POST /student/idea-check": [long("text", 20, "Describe the idea in at least 20 characters")],
  "POST /student/proposals": [required("title", "Title"), abstract, features],
  "PATCH /student/proposals/:id": [abstract, features],
  "POST /groups/:groupId/tasks": [required("title", "Title")],
  "POST /groups/:groupId/messages": [required("content", "Message")],
  "POST /groups/:groupId/notes": [required("content", "Note")],
  "POST /groups/:groupId/suggestions": [required("content", "Suggestion")],
  "POST /groups/:groupId/meetings": [required("meetingDate", "Meeting date"), required("discussion", "Discussion")],
  "POST /groups/:groupId/requests": [long("reason", 10, "Explain the reason in at least 10 characters")],
  "POST /supervisor/broadcast": [required("title", "Title"), required("message", "Message")],
  "POST /admin/users": [required("name", "Name"), name, email],
  "POST /admin/institutes": [name, code],
  "POST /admin/departments": [name, code],
  "POST /admin/sessions": [long("name", 2, "Session name is too short")],
  "POST /admin/announcements": [required("title", "Title"), required("content", "Message")],
  "POST /chatbot": [required("message", "Message")],
};

// Returns the first problem, or null when the form is fine
export function findProblem(route, body) {
  for (const check of RULES[route] || []) {
    const problem = check(body);
    if (problem) return problem;
  }
  return null;
}
