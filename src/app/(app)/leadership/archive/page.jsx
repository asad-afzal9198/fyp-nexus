"use client";

// Project archive for the rector, dean and head of department

import { useState } from "react";
import { motion } from "framer-motion";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Search, Archive, Trophy, Users } from "lucide-react";
import { get } from "@/lib/api";
import { plural } from "@/lib/format";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

export default function ArchivePage() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const params = { page, limit: 12, ...(search && { search }) };
  const q = useQuery({ queryKey: ["leadership", "archive", params], queryFn: () => get("/leadership/archive", params), placeholderData: keepPreviousData });

  return (
    <>
      <PageHeader title="Project archive" subtitle="Every completed project, searchable by title, abstract or supervisor" />
      <label className="relative mb-5 block">
        <span className="sr-only">Search the archive</span>
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
        <input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="e.g. irrigation, face recognition, Dr. Usman"
          className="h-11 w-full rounded-tile border border-line-strong bg-surface pl-10 pr-3 text-[15px] focus:border-forest focus:outline-none focus:ring-4 focus:ring-forest/10"
        />
      </label>

      {q.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-56" />
          ))}
        </div>
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={q.refetch} />
      ) : q.data.projects.length === 0 ? (
        <Panel>
          <EmptyState icon={Archive} title={search ? "No projects match" : "The archive is empty"} text={search ? "Try different words." : "Projects are added when a session is archived."} />
        </Panel>
      ) : (
        <>
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {q.data.projects.map((p, i) => (
              <motion.li key={p.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.03 }} className="flex flex-col panel p-5">
                <div className="flex items-start justify-between gap-2 text-[12.5px] text-ink-3">
                  <span>
                    {p.batch || p.year}, {p.department.code}
                  </span>
                  {p.finalGrade != null && <span className="num font-semibold text-ink">{p.finalGrade}%</span>}
                </div>
                <h2 className="mt-1 text-[16px] font-semibold leading-snug">{p.title}</h2>
                <p className="mt-1.5 line-clamp-3 text-[13.5px] text-ink-2">{p.abstract}</p>
                <p className="mt-3 flex items-start gap-1.5 text-[12.5px] text-ink-2">
                  <Users className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {p.teamMembers.join(", ") || "Team not recorded"}
                  {p.supervisorName && `; ${p.supervisorName}`}
                </p>
                <div className="mt-auto flex flex-wrap gap-1.5 pt-3">
                  {p.awards.map((a) => (
                    <Badge key={a.title} tone="marigold">
                      <Trophy className="h-3 w-3" aria-hidden="true" /> {a.title}
                    </Badge>
                  ))}
                  {p.domain && <Badge tone="forest">{p.domain}</Badge>}
                  {p.techStack.slice(0, 3).map((t) => (
                    <Badge key={t}>{t}</Badge>
                  ))}
                </div>
              </motion.li>
            ))}
          </ul>
          {q.data.pagination.totalPages > 1 && (
            <div className="mt-5 flex items-center justify-between text-sm text-ink-2">
              <span>
                {plural(q.data.pagination.total, "project")}, page {page} of {q.data.pagination.totalPages}
              </span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <Button variant="outline" size="sm" disabled={page >= q.data.pagination.totalPages} onClick={() => setPage((p) => p + 1)}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
