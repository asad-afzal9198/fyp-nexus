// Answers the app's API calls inside the browser. lib/api.js hands every request to
// this file instead of the network, so no screen has to know the backend is missing.

import { AxiosError, AxiosHeaders } from "axios";
import { byId, fail, save } from "./db";
import { findProblem } from "./rules";
import account from "./routes/account";
import student from "./routes/student";
import supervisor from "./routes/supervisor";
import workspace from "./routes/workspace";
import admin from "./routes/admin";
import leadership from "./routes/leadership";

// "GET /groups/:groupId/tasks" becomes { method, pattern, names, handler }
const routes = Object.entries({ ...account, ...student, ...supervisor, ...workspace, ...admin, ...leadership }).map(([key, handler]) => {
  const [method, path] = key.split(" ");
  const names = [...path.matchAll(/:(\w+)/g)].map((m) => m[1]);
  return { method, handler, names, path, pattern: new RegExp(`^${path.replace(/\./g, "\\.").replace(/:\w+/g, "([^/]+)")}$`) };
});

// These requests work without login
const OPEN = ["/auth/login", "/auth/forgot-password", "/auth/password-link", "/auth/set-password"];
// Which roles may use each area of the API
const AREA = { student: ["STUDENT"], supervisor: ["SUPERVISOR"], admin: ["DEPT_ADMIN", "SUPER_ADMIN"], leadership: ["RECTOR", "DEAN", "HOD", "SUPER_ADMIN", "DEPT_ADMIN"] };

// Handles one request: find the route, check login and role, check the form, run the rule
async function handle(config) {
  const [path, search = ""] = config.url.split("?");
  const method = (config.method || "get").toUpperCase();
  const query = Object.fromEntries(new URLSearchParams(search));
  for (const [k, v] of Object.entries(config.params || {})) if (v !== undefined && v !== null && v !== "") query[k] = String(v);

  const route = routes.find((r) => r.method === method && r.pattern.test(path)) || fail(404, "This isn't available in the demo");
  const values = route.pattern.exec(path).slice(1).map(decodeURIComponent);
  const params = Object.fromEntries(route.names.map((n, i) => [n, values[i]]));

  let user = null;
  if (!OPEN.includes(path)) {
    const token = AxiosHeaders.from(config.headers).get("Authorization") || "";
    user = byId("user", token.replace("Bearer mock.", ""));
    if (!user?.isActive) fail(401, "Please sign in again");
    if (user.mustChangePassword && !["/auth/me", "/auth/change-password"].includes(path)) {
      // Requests that send a file use FormData; the others use JSON
      throw Object.assign(new Error("Choose your own password to continue"), { status: 403, code: "PASSWORD_CHANGE_REQUIRED" });
    }
    const allowed = AREA[path.split("/")[1]];
    if (allowed && !allowed.includes(user.role)) fail(403, "You do not have permission to do this");
  }

  const form = config.data instanceof FormData ? Object.fromEntries(config.data) : null;
  // Everything except GET may change data, so save it
  const body = form || (typeof config.data === "string" && config.data ? JSON.parse(config.data) : config.data || {});
  const problem = findProblem(`${method} ${route.path}`, body);
  if (problem) fail(400, problem);
  const result = await route.handler({ user, params, query, body, file: form?.file });
  if (method !== "GET") save();
  return result;
}

// Short wait, so loading states can be seen
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Gives axios the same kind of answer or error as a real server
export default async function mockAdapter(config) {
  await wait(120); // long enough to see the loading states
  const respond = (status, data, headers = {}) => ({ data, status, statusText: "", headers, config, request: null });
  try {
    const result = await handle(config);
    if (result?.blob) return respond(200, result.blob, { "content-disposition": `attachment; filename="${result.fileName}"` });
    // A copy, so a screen can never change the stored rows by accident
    return respond(200, JSON.parse(JSON.stringify(result)));
  } catch (err) {
    if (!err.status) console.error("Mock API error:", config.method, config.url, err);
    let data = { message: err.status ? err.message : "Something went wrong in the demo data", ...(err.code && { code: err.code }) };
    if (config.responseType === "blob") data = new Blob([JSON.stringify(data)], { type: "application/json" });
    throw new AxiosError(err.message, "ERR_BAD_REQUEST", config, null, respond(err.status || 500, data));
  }
}
