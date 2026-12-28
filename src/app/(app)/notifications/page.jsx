"use client";

// Notifications: read, filter and delete them, 20 on each page

import clsx from "clsx";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellOff, CheckCheck, Trash2 } from "lucide-react";
import { api, get } from "@/lib/api";
import { fmtAgo, fmtDate } from "@/lib/format";
import { notificationIcon } from "@/components/shell/notificationMeta";
import PageHeader from "@/components/ui/PageHeader";
import Button from "@/components/ui/Button";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

export default function NotificationsPage() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const router = useRouter();
  const qc = useQueryClient();

  const q = useQuery({
    queryKey: ["notifications", "page", unreadOnly, page],
    queryFn: () => get("/notifications", { unreadOnly, page, limit: 20 }),
    placeholderData: keepPreviousData,
  });
  // Loads the list again after a change
  const refresh = () => qc.invalidateQueries({ queryKey: ["notifications"] });
  const readOne = useMutation({ mutationFn: (id) => api.patch(`/notifications/${id}/read`), onSuccess: refresh });
  const readAll = useMutation({ mutationFn: () => api.post("/notifications/read-all"), onSuccess: refresh });
  const remove = useMutation({ mutationFn: (id) => api.delete(`/notifications/${id}`), onSuccess: refresh });

  if (q.isLoading) return <DashboardSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const { notifications, unreadCount, pagination } = q.data;

  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle={unreadCount ? `${unreadCount} unread` : "You're all caught up"}
        actions={
          <>
            <div className="segmented" role="tablist" aria-label="Filter">
              {[
                [false, "All"],
                [true, "Unread"],
              ].map(([val, label]) => (
                <button
                  key={label}
                  role="tab"
                  aria-selected={unreadOnly === val}
                  onClick={() => {
                    setUnreadOnly(val);
                    setPage(1);
                  }}
                  className={clsx("rounded-[8px] px-3 py-1.5 transition-colors", unreadOnly === val ? "bg-forest text-white" : "text-ink-2 hover:text-ink")}
                >
                  {label}
                </button>
              ))}
            </div>
            {unreadCount > 0 && (
              <Button variant="outline" size="sm" onClick={() => readAll.mutate()} loading={readAll.isPending}>
                <CheckCheck className="h-4 w-4" aria-hidden="true" /> Mark all read
              </Button>
            )}
          </>
        }
      />

      <div className="panel overflow-hidden">
        {notifications.length === 0 ? (
          <EmptyState icon={BellOff} title={unreadOnly ? "No unread notifications" : "No notifications yet"} text="Updates about requests, tasks, feedback and deadlines will show up here." />
        ) : (
          <ul>
            <AnimatePresence initial={false}>
              {notifications.map((n) => {
                const Icon = notificationIcon(n.type);
                return (
                  <motion.li key={n.id} layout exit={{ opacity: 0, height: 0 }} className={clsx("group flex gap-4 border-b border-line/70 px-5 py-4 last:border-0", !n.isRead && "bg-marigold-tint/35")}>
                    <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-forest-mist text-forest">
                      <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                    </span>
                    <button
                      className="min-w-0 flex-1 text-left"
                      onClick={() => {
                        if (!n.isRead) readOne.mutate(n.id);
                        if (n.link) router.push(n.link);
                      }}
                    >
                      <span className="flex items-center gap-2">
                        <span className="font-medium">{n.title}</span>
                        {!n.isRead && <span className="h-2 w-2 rounded-full bg-marigold" aria-label="Unread" />}
                      </span>
                      <span className="mt-0.5 block text-[14px] text-ink-2">{n.message}</span>
                      <span className="mt-1 block text-[12.5px] text-ink-3" title={fmtDate(n.createdAt)}>
                        {fmtAgo(n.createdAt)}
                      </span>
                    </button>
                    <button
                      onClick={() => remove.mutate(n.id)}
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-ink-3 opacity-0 transition-opacity hover:bg-risk-tint hover:text-risk focus:opacity-100 group-hover:opacity-100"
                      aria-label="Delete notification"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>

      {pagination.totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm text-ink-2">
          <span>
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <Button variant="outline" size="sm" disabled={page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)}>
              Next
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
