"use client";

// Signed-in user: login, logout and sharing the user with every page

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { api, tokenStore } from "./api";
import { ROLE_HOME } from "./roles";

const AuthContext = createContext(null);
// Note for the "change your password?" popup; it stays until the user answers
export const ASK_KEY = "fyp_ask_password";

// Wraps the app, so every page can read the user
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | authenticated | guest
  const router = useRouter();
  const queryClient = useQueryClient();

  // On first load, restore the session from the saved token
  useEffect(() => {
    if (!tokenStore.get()) {
      setStatus("guest");
      return;
    }
    api
      .get("/auth/me")
      .then((r) => {
        setUser(r.data.user);
        setStatus("authenticated");
      })
      .catch(() => {
        tokenStore.clear();
        setStatus("guest");
      });
  }, []);

  // Checks the email and password, saves the token and opens the home page of the role
  const login = useCallback(
    async (email, password, next) => {
      const { data } = await api.post("/auth/login", { email, password });
      tokenStore.set(data.token);
      // Still using the password made by the portal: the popup asks about it once per login
      if (data.user.mustChangePassword) sessionStorage.setItem(ASK_KEY, "1");
      else sessionStorage.removeItem(ASK_KEY);
      setUser(data.user);
      setStatus("authenticated");
      router.replace(next && next.startsWith("/") ? next : ROLE_HOME[data.user.role] || "/");
      return data.user;
    },
    [router]
  );

  // Removes the token and all loaded data, then opens the login page
  const logout = useCallback(() => {
    tokenStore.clear();
    queryClient.clear();
    setUser(null);
    setStatus("guest");
    router.replace("/login");
  }, [router, queryClient]);

  // Merge changes (e.g. a new profile picture) into the signed-in user
  const updateUser = useCallback((patch) => setUser((u) => (u ? { ...u, ...patch } : u)), []);

  return <AuthContext.Provider value={{ user, status, login, logout, updateUser }}>{children}</AuthContext.Provider>;
}

// Any component can call useAuth() to get the user
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
