"use client";

// Bell in the top bar, with the number of unread notifications

import clsx from "clsx";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck } from "lucide-react";
import { api, get } from "@/lib/api";
import { fmtAgo } from "@/lib/format";
import { notificationIcon } from "./notificationMeta";

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const router = useRouter();
  const qc = useQueryClient();

  const { data } = useQuery({
    queryKey: ["notifications", "bell"],
    queryFn: () => get("/notifications", { limit: 8 }),
    refetchInterval: 60_000, // fallback if the live connection drops
  });
  const unread = data?.unreadCount || 0;

  const readOne = useMutation({
    mutationFn: (id) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });
  const readAll = useMutation({
    mutationFn: () => api.post("/notifications/read-all"),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const onClick = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative grid h-10 w-10 place-items-center rounded-tile text-ink-2 hover:bg-forest-mist/60 hover:text-ink"
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        aria-expanded={open}
      >
        <Bell className="h-5 w-5" />
        <AnimatePresence>
          {unread > 0 && (
            <motion.span
              key={unread}
              initial={{ scale: 0.4 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              transition={{ type: "spring", stiffness: 500, damping: 18 }}
              className="absolute right-1 top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-risk px-1 text-[11px] font-semibold text-white"
            >
              {unread > 9 ? "9+" : unread}
            </motion.span>
          )}
        </AnimatePresence>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            className="absolute right-0 top-12 z-40 w-[min(380px,calc(100vw-2rem))] origin-top-right overflow-hidden rounded-panel border border-line bg-surface shadow-pop"
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="text-[15px] font-semibold">Notifications</h2>
              {unread > 0 && (
                <button onClick={() => readAll.mutate()} className="inline-flex items-center gap-1 text-[13px] text-forest hover:underline">
                  <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                </button>
              )}
            </div>
            <ul className="scrollbar-thin max-h-[420px] overflow-y-auto">
              {!data?.notifications?.length && <li className="px-4 py-10 text-center text-sm text-ink-3">You're all caught up.</li>}
              {data?.notifications?.map((n) => {
                const Icon = notificationIcon(n.type);
                return (
                  <li key={n.id}>
                    <button
                      onClick={() => {
                        if (!n.isRead) readOne.mutate(n.id);
                        setOpen(false);
                        if (n.link) router.push(n.link);
                      }}
                      className={clsx("flex w-full gap-3 border-b border-line/70 px-4 py-3 text-left transition-colors hover:bg-paper", !n.isRead && "bg-marigold-tint/40")}
                    >
                      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-forest-mist text-forest">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-2">
                          <span className="text-[14px] font-medium leading-snug">{n.title}</span>
                          {!n.isRead && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-marigold" aria-label="Unread" />}
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-[13px] text-ink-2">{n.message}</span>
                        <span className="mt-1 block text-[12px] text-ink-3">{fmtAgo(n.createdAt)}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <Link href="/notifications" onClick={() => setOpen(false)} className="block px-4 py-3 text-center text-[13px] font-medium text-forest hover:bg-paper">
              See all notifications
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
