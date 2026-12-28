// All requests of the app go through this file

import axios from "axios";

// Address of the real backend, used when the mock API is off
export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
const TOKEN_KEY = "fyp_token";

// Reads, saves and removes the login token in the browser
export const tokenStore = {
  get: () => (typeof window === "undefined" ? null : window.localStorage.getItem(TOKEN_KEY)),
  set: (t) => window.localStorage.setItem(TOKEN_KEY, t),
  clear: () => window.localStorage.removeItem(TOKEN_KEY),
};

// One axios client for the whole app
export const api = axios.create({ baseURL: `${API_URL}/api` });

// Demo mode: answers come from sample data in src/mock instead of the backend.
// To use the real backend, set NEXT_PUBLIC_USE_MOCK=false in .env.local.
export const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK !== "false";
if (USE_MOCK) api.defaults.adapter = (config) => import("@/mock/adapter").then((m) => m.default(config));

// Attach the login token to every request
api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let reloading = false;

// A 401 anywhere means the session is gone: clear it and go to login
api.interceptors.response.use(
  (res) => res,
  (error) => {
    if (error.response?.status === 401 && typeof window !== "undefined" && !error.config?.url?.includes("/auth/login")) {
      tokenStore.clear();
      if (!window.location.pathname.startsWith("/login")) {
        window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
      }
    }
    // An admin reset this person's password while they were signed in: reload, and
    // the app shows the "choose your own password" screen
    if (error.response?.data?.code === "PASSWORD_CHANGE_REQUIRED" && !reloading) {
      reloading = true;
      window.location.reload();
    }
    return Promise.reject(error);
  }
);

// The server's message, or a sensible fallback
export function errorMessage(error, fallback = "Something went wrong. Please try again.") {
  if (!error?.response) return "Can't reach the server. Check that the backend is running.";
  const data = error.response.data;
  if (data?.errors?.length) return data.errors.map((e) => e.message).join(". ");
  return data?.message || fallback;
}

// Small helper for TanStack Query: GET and return the body
export const get = (url, params) => api.get(url, { params }).then((r) => r.data);
