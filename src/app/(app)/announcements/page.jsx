"use client";

// Notices from the coordinator and the university, shown to every role

import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { Megaphone } from "lucide-react";
import { get } from "@/lib/api";
import { fmtDate, fmtAgo } from "@/lib/format";
import { ROLE_LABEL } from "@/lib/roles";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Badge from "@/components/ui/Badge";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

export default function AnnouncementsPage() {
  const q = useQuery({ queryKey: ["announcements"], queryFn: () => get("/announcements") });
  if (q.isLoading) return <DashboardSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const list = q.data.announcements;

  return (
    <>
      <PageHeader title="Announcements" subtitle="Notices from your FYP coordinator and the university" />
      {list.length === 0 ? (
        <Panel>
          <EmptyState icon={Megaphone} title="No announcements yet" text="Notices from your coordinator and the university appear here." />
        </Panel>
      ) : (
        <ol className="max-w-3xl space-y-4">
          {list.map((a, i) => (
            <motion.li key={a.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 6) * 0.04 }} className="panel p-5">
              <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-ink-3">
                <span title={fmtDate(a.createdAt)}>{fmtAgo(a.createdAt)}</span>
                <span>by {a.author.name}, {ROLE_LABEL[a.author.role]}</span>
                {a.session ? <Badge tone="forest">{a.session.name}</Badge> : a.department ? <Badge>{a.department.code}</Badge> : <Badge tone="marigold">University-wide</Badge>}
              </div>
              <h2 className="mt-2 text-[18px] font-semibold">{a.title}</h2>
              <p className="mt-1.5 max-w-[72ch] whitespace-pre-line text-[15px] leading-relaxed text-ink-2">{a.content}</p>
            </motion.li>
          ))}
        </ol>
      )}
    </>
  );
}
