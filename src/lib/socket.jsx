"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { API_URL, USE_MOCK, tokenStore } from "./api";
import { useAuth } from "./auth";

const SocketContext = createContext(null);

// One live connection per logged-in user: pushes notifications instantly
// and is reused by project chat.
export function SocketProvider({ children }) {
  const { status, user } = useAuth();
  const ready = status === "authenticated" && !user?.mustChangePassword;
  const queryClient = useQueryClient();
  const [socket, setSocket] = useState(null);

  useEffect(() => {
    if (!ready) return;
    if (USE_MOCK) {
      import("@/mock/socket").then((m) => setSocket(m.createMockSocket()));
      return () => setSocket(null);
    }
    let s = null;
    let cancelled = false;

    // Downloaded after sign-in, so it never delays the login page or first screen
    import("socket.io-client")
      .then(({ io }) => {
        if (cancelled) return;
        s = io(API_URL, { auth: { token: tokenStore.get() }, transports: ["websocket", "polling"] });
        s.on("notification:new", (n) => {
          toast(n.title, { description: n.message });
          queryClient.invalidateQueries({ queryKey: ["notifications"] });
        });
        setSocket(s);
      })
      .catch(() => {}); // the notification bell still refreshes every minute

    return () => {
      cancelled = true;
      s?.disconnect();
      setSocket(null);
    };
  }, [ready, queryClient]);

  return <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>;
}

export const useSocket = () => useContext(SocketContext);
