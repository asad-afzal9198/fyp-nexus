// Stand-ins for the AI service. They compare words and use ready-made text, so the AI
// screens work without a key or a server. These are not real AI answers.
// Only the assistant can use a real model, through askModel() below.

import { all, byId, sort } from "./db";
import { settingsOf } from "./shared";

// Common words that say nothing about a project
const COMMON = new Set("the and for with that this from are was has have can will into using use based system project app web their they them its when where which who also not more".split(" "));
// The important words of a text, each one once
const words = (text) => new Set(String(text).toLowerCase().match(/[a-z]{3,}/g)?.filter((w) => !COMMON.has(w)) || []);

// How many words two texts share, from 0 to 0.97
function similarity(a, b) {
  const x = words(a), y = words(b);
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared ? Math.min(0.97, Math.round((shared / Math.sqrt(x.size * y.size)) * 135) / 100) : 0;
}

// Compares an idea with archived projects and gives a score, matches and suggestions
export function checkOriginality({ title = "", text, features = [], departmentId }) {
  const settings = settingsOf(departmentId);
  const idea = `${title} ${text} ${features.join(" ")}`;
  const matches = sort(
    all("archivedProject").map((p) => ({
      projectId: p.id, title: p.title, year: p.year, source: "archive", abstract: p.abstract, features: p.features, techStack: p.techStack,
      similarity: similarity(idea, `${p.title} ${p.abstract} ${p.features.join(" ")}`),
      shared: p.features.filter((f) => similarity(f, idea) > 0.25).slice(0, 3),
    })),
    "-similarity"
  ).slice(0, 5).filter((m) => m.similarity > 0.1);
  const score = matches[0]?.similarity || 0;
  const verdict = score >= settings.duplicateThreshold ? "LIKELY_DUPLICATE" : score >= settings.similarThreshold ? "SIMILAR" : "ORIGINAL";
  const pastFeatures = matches.slice(0, 3).flatMap((m) => m.features).join(" ");
  const overlappingFeatures = features.filter((f) => similarity(f, pastFeatures) > 0.3);
  return {
    score, verdict, matches, overlappingFeatures,
    newFeatures: features.filter((f) => !overlappingFeatures.includes(f)),
    suggestions: [
      { title: "Choose a specific group of users", description: "Design for one clear audience, such as one crop, one course or one type of clinic." },
      { title: "Add a feature past projects lack", description: matches[0] ? `Go further than "${matches[0].title}", for example with alerts, predictions or offline use.` : "Alerts, predictions or offline use would make the idea stand out." },
      { title: "Measure the result", description: "Plan a small test with real users and report what improved." },
    ],
  };
}

// Scores supervisors by research area and open slots; returns the best five
export function recommendSupervisors(text, candidates) {
  const scored = candidates.map((c) => {
    const areas = c.researchAreas.filter((a) => similarity(a, text) > 0);
    const score = Math.min(0.96, 0.42 + areas.length * 0.2 + (c.slots.available > 0 ? 0.06 : 0));
    const reasons = [...areas.map((a) => `Works on ${a}`), c.slots.available ? `${c.slots.available} slots open` : "No slots open"];
    return { supervisorId: c.id, name: c.name, designation: c.designation, score, reasons, slots: c.slots, avatarUrl: c.avatarUrl };
  });
  return sort(scored, "-score").slice(0, 5);
}

// Makes a summary from the first sentences and tasks from the next steps
export function summarizeMeeting(meeting, members) {
  const steps = String(meeting.nextSteps || "").split(/[,.;\n]+/).map((s) => s.trim()).filter((s) => s.length > 4);
  const first = meeting.discussion.split(/(?<=[.!?])\s+/).slice(0, 2).join(" ");
  return {
    summary: steps.length ? `${first} Next: ${steps.join("; ")}.` : first,
    actionItems: steps.map((title) => ({
      title: title[0].toUpperCase() + title.slice(1),
      assigneeId: members.find((m) => title.toLowerCase().includes(m.name.split(" ")[0].toLowerCase()))?.id || null,
      dueDate: new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10),
    })),
  };
}

// Sentences for the Rector's page, made from the numbers
export function leadershipInsights({ kpis, domains, workload }) {
  const top = domains[0];
  return {
    usedLlm: false,
    summary: `${kpis.activeProjects} projects are active with an average progress of ${kpis.averageProgress}%. ${kpis.atRisk} need urgent attention and ${kpis.unallocated} still have no supervisor.`,
    highlights: [top && `${top.name} is the most common area this year (${top.count} project${top.count === 1 ? "" : "s"}).`, `Supervisors guide ${workload.average} groups on average; the busiest has ${workload.max}.`, `${kpis.archivedProjects} completed projects are in the archive.`].filter(Boolean),
    recommendations: [kpis.unallocated ? "Assign supervisors to the remaining groups this week." : null, kpis.atRisk ? "Ask supervisors of high-risk projects for a short recovery plan." : null, workload.withoutGroups ? `${workload.withoutGroups} supervisor${workload.withoutGroups === 1 ? " has" : "s have"} no groups yet and can take new ones.` : null].filter(Boolean),
  };
}

// Date in the form 27 December 2026
const date = (d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

// The handbook parts this user may see
const handbookFor = (user) => all("knowledgeChunk", (c) => !c.departmentId || !user.departmentId || c.departmentId === user.departmentId);

// A real answer from Gemini (src/app/api/assistant), or null when no API key is set
export async function askModel(message, history, { user, group, milestones, tasks }) {
  const context = {
    name: user.name, role: user.role, today: date(Date.now()),
    group: group && { name: group.name, project: group.projectTitle, status: group.status, progress: `${group.progress}%`, supervisor: byId("user", group.supervisorId)?.name },
    upcomingDeadlines: milestones.map((m) => ({ title: m.title, due: date(m.dueDate) })),
    myOpenTasks: tasks.map((t) => ({ title: t.title, due: t.dueDate && date(t.dueDate) })),
  };
  const res = await fetch("/api/assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, context, history: history.map(({ role, content }) => ({ role, content })), handbook: handbookFor(user).map(({ source, content }) => ({ source, content })) }),
  }).catch(() => null);
  if (!res || res.status === 501) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.message || "The assistant has a problem right now"), { status: res.status });
  return data;
}

// Sample answers for when no API key is set
export function answerQuestion(question, { user, group, milestones, tasks }) {
  const q = question.toLowerCase();
  const plain = (answer) => ({ answer, sources: [] });
  if (/^(hi|hello|hey|salam|assalam)/.test(q)) return plain(`Hello ${user.name.split(" ")[0]}! Ask me about FYP rules, your deadlines or your tasks.`);
  if (/deadline|due|milestone/.test(q) && milestones.length) return plain(`Your next deadline is ${milestones[0].title} on ${date(milestones[0].dueDate)}.${milestones[1] ? ` After that comes ${milestones[1].title} on ${date(milestones[1].dueDate)}.` : ""}`);
  if (/task/.test(q)) return plain(tasks.length ? `You have ${tasks.length} open task${tasks.length === 1 ? "" : "s"}:\n\n${tasks.map((t) => `- ${t.title}${t.dueDate ? ` (due ${date(t.dueDate)})` : ""}`).join("\n")}` : "You have no open tasks right now.");
  if (/progress|my (group|project)/.test(q) && group) return plain(`"${group.name}" is ${group.progress}% complete.`);
  if (/rest|graphql/.test(q)) return plain("REST has a separate address for each kind of data, such as `/tasks` or `/groups`. GraphQL has one address, and the client lists exactly the fields it needs.\n\nREST is simpler to build and cache. GraphQL helps when screens need data from many places at once.");
  const best = sort(handbookFor(user).map((c) => ({ c, score: similarity(question, `${c.source} ${c.content}`) })), "-score")[0];
  if (best?.score > 0.15) return { answer: best.c.content, sources: [{ source: best.c.source, snippet: best.c.content }] };
  return plain("I only have sample answers for now. To let me answer any question, add a free GEMINI_API_KEY to .env.local (see the README) and restart. Until then, ask me about your next deadline, your open tasks, the SRS format, late submissions or evaluation marks.");
}

// Sample risk score from overdue tasks, days without activity and the stage
export const riskFor = (group, overdue, idleDays) => {
  const score = Math.min(0.95, 0.12 + overdue * 0.18 + (idleDays > 7 ? 0.25 : 0) + (["PROPOSAL_SUBMITTED", "REVISION_REQUIRED", "SEEKING_SUPERVISOR", "FORMING"].includes(group.status) ? 0.3 : 0));
  const reasons = [overdue && `${overdue} task${overdue === 1 ? " is" : "s are"} overdue`, idleDays > 7 && "No activity in the last week", !byId("user", group.supervisorId) && "No supervisor yet", group.status === "PROPOSAL_SUBMITTED" && "The proposal is not approved yet"].filter(Boolean);
  return { score, reasons: reasons.length ? reasons : ["Steady progress"] };
};
