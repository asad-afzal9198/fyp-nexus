// The mock "database": sample rows from data.json, kept in memory and saved in this
// browser, so changes are still there after a refresh. Nothing is sent to a server.
//
// To start again with fresh sample data, run this in the browser console and refresh:
//   localStorage.removeItem("fyp_mock_db")

import seed from "./data.json";

const KEY = "fyp_mock_db";
const DAY = 24 * 60 * 60 * 1000;
const ISO = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/;

// Sample dates move forward with the calendar, so "due in 4 days" stays true
function freshTables() {
  const shift = Math.max(0, Math.floor((Date.now() - Date.parse(seed.savedAt)) / DAY)) * DAY;
  return JSON.parse(JSON.stringify(seed.tables), (k, v) =>
    shift && typeof v === "string" && ISO.test(v) ? new Date(Date.parse(v) + shift).toISOString() : v
  );
}

// Uses the saved copy if there is one, otherwise the sample data
function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved?.version === seed.savedAt) return { suggestion: [], ...saved.tables }; // saved before suggestions existed
  } catch {}
  return freshTables();
}

// All tables, kept in memory
export let tables = load();

// Saves all tables in this browser
export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ version: seed.savedAt, tables }));
  } catch {} // storage full or blocked: the demo still works until the next refresh
}

// Another tab changed the data: use the newest copy here too
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) tables = load();
  });
}

// ---------------- Small query helpers ----------------

// all: every matching row. one: the first match. byId: the row with this id. count: how many.
export const all = (table, test = () => true) => tables[table].filter(test);
export const one = (table, test) => tables[table].find(test) || null;
export const byId = (table, id) => (id ? one(table, (r) => r.id === id) : null);
export const count = (table, test) => all(table, test).length;

// Adds a row with a new id and the current time
export function insert(table, row) {
  const saved = { id: newId(), createdAt: now(), ...row };
  tables[table].push(saved);
  return saved;
}

// Rows that belong to a deleted row are deleted with it
const CHILDREN = {
  group: [["groupMember", "groupId"], ["groupInvite", "groupId"], ["supervisionRequest", "groupId"], ["proposal", "groupId"], ["task", "groupId"], ["suggestion", "groupId"]],
  evaluationPanel: [["panelMember", "panelId"], ["panelGroup", "panelId"], ["presentationSlot", "panelId"]],
  user: [["studentProfile", "userId"], ["supervisorProfile", "userId"], ["groupInvite", "invitedUserId"], ["notification", "userId"]],
  archivedProject: [["award", "archivedProjectId"]],
};

// Deletes matching rows and everything that belongs to them
export function remove(table, test) {
  const gone = all(table, test);
  tables[table] = tables[table].filter((r) => !gone.includes(r));
  for (const [child, key] of CHILDREN[table] || []) remove(child, (r) => gone.some((g) => g.id === r[key]));
  return gone.length;
}

// Current time as text
export const now = () => new Date().toISOString();
// New id that nobody else has
export const newId = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
// Date that is n days from now
export const daysFromNow = (n) => new Date(Date.now() + n * DAY).toISOString();

// A deadline picked as a day lasts until 11:59 pm Pakistan time
export function endOfDay(v) {
  if (!v) return v;
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(Date.parse(`${v}T23:59:59.999Z`) - 300 * 60000).toISOString() : new Date(v).toISOString();
}

// pick keeps only the named fields; omit leaves them out
export const pick = (row, keys) => (row ? Object.fromEntries(keys.split(" ").map((k) => [k, row[k] ?? null])) : null);
export const omit = (row, ...keys) => Object.fromEntries(Object.entries(row).filter(([k]) => !keys.includes(k)));

// sort(rows, "-createdAt", "name"): a minus means newest or largest first; empty values last
export function sort(rows, ...keys) {
  const value = (r, k) => (typeof k === "function" ? k(r) : r[k]);
  return [...rows].sort((a, b) => {
    for (const key of keys) {
      const desc = typeof key === "string" && key[0] === "-";
      const k = desc ? key.slice(1) : key;
      const x = value(a, k), y = value(b, k);
      if (x === y) continue;
      if (x == null) return 1;
      if (y == null) return -1;
      const order = typeof x === "string" ? x.localeCompare(y) : x - y;
      if (order) return desc ? -order : order;
    }
    return 0;
  });
}

// Cuts a list into pages
export function paginate(rows, query, size = 20) {
  const page = Number(query.page) || 1;
  const limit = Number(query.limit) || size;
  return {
    rows: rows.slice((page - 1) * limit, page * limit),
    pagination: { page, limit, total: rows.length, totalPages: Math.ceil(rows.length / limit) },
  };
}

// Search that ignores capital letters
export const has = (text, search) => String(text || "").toLowerCase().includes(String(search).toLowerCase());

// Stops a request with the same kind of error the real API sends
export function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
