"use client";

// Everything the whole app shares: data cache, signed-in user, live connection and messages

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { Toaster } from "sonner";
import { AuthProvider } from "@/lib/auth";
import { SocketProvider } from "@/lib/socket";

export default function Providers({ children }) {
  const [queryClient] = useState(() => {
    const qc = new QueryClient({
      defaultOptions: {
        // Data stays fresh for 30 seconds; only server errors are tried again
        queries: { staleTime: 30_000, gcTime: 10 * 60_000, refetchOnWindowFocus: false, retry: (count, err) => err?.response?.status >= 500 && count < 2 },
      },
    });
    // Lists that rarely change but are used on many pages (edits still refresh them at once)
    qc.setQueryDefaults(["departments"], { staleTime: 10 * 60_000 });
    qc.setQueryDefaults(["admin", "sessions"], { staleTime: 2 * 60_000 });
    return qc;
  });

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <SocketProvider>
          {/* Respect the operating system's "reduce motion" setting everywhere */}
          <MotionConfig reducedMotion="user">{children}</MotionConfig>
          <Toaster
            position="top-right"
            toastOptions={{
              classNames: {
                toast: "!rounded-tile !border-line !bg-surface !text-ink !shadow-pop !font-sans",
                description: "!text-ink-2",
              },
            }}
          />
        </SocketProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
