"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { get } from "@/lib/api";
import { defaultSessionId } from "@/lib/sessions";
import { Select } from "@/components/ui/Field";

// Sessions the admin can see, defaulting to the active one
export function useSessionPicker() {
  const q = useQuery({ queryKey: ["admin", "sessions"], queryFn: () => get("/admin/sessions") });
  const [picked, setSessionId] = useState("");
  const sessions = q.data?.sessions || [];
  const sessionId = picked || defaultSessionId(sessions);

  const picker = sessions.length ? (
    <Select id="session" label="Session" value={sessionId} onChange={(e) => setSessionId(e.target.value)}>
      {sessions.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name}
          {s.department ? ` (${s.department.code})` : ""}
          {s.status === "ACTIVE" ? ", active" : ""}
        </option>
      ))}
    </Select>
  ) : null;

  return { sessionId, session: sessions.find((s) => s.id === sessionId), sessions, picker, loading: q.isLoading, empty: q.isSuccess && !sessions.length, error: q.error };
}
