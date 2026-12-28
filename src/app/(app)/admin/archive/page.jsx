"use client";

// Project archive of the coordinator: search, import and remove completed projects

import { useState } from "react";
import { motion } from "framer-motion";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Search, Archive, FileSpreadsheet, Trash2, Users, Trophy } from "lucide-react";
import { api, get } from "@/lib/api";
import { plural } from "@/lib/format";
import { useAction } from "@/lib/useAction";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import { ConfirmDialog } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";
import ImportArchive from "@/components/admin/ImportArchive";

export default function AdminArchive() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [importing, setImporting] = useState(false);
  const [removing, setRemoving] = useState(null);
  const params = { page, limit: 12, ...(search && { search }) };
  const q = useQuery({ queryKey: ["admin", "archive", params], queryFn: () => get("/admin/archive", params), placeholderData: keepPreviousData });
  const remove = useAction((p) => api.delete(`/admin/archive/${p.id}`), { invalidate: [["admin", "archive"]], onSuccess: () => setRemoving(null), onError: () => setRemoving(null) });

  return (
    <>
      <PageHeader
        title="Project archive"
        subtitle="Completed projects. Every new proposal is checked against these for originality."
        actions={
          <Button onClick={() => setImporting(true)}>
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" /> Import past projects
          </Button>
        }
      />
      <p className="mb-4 max-w-3xl text-[13.5px] text-ink-2">
        Groups are added here automatically when you archive a session on the Evaluation page. Import older projects from Excel so the checker knows about them too.
      </p>
      <label className="relative mb-5 block">
        <span className="sr-only">Search the archive</span>
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
        <input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search by title, abstract or supervisor"
          className="h-11 w-full rounded-tile border border-line-strong bg-surface pl-10 pr-3 text-[15px] focus:border-forest focus:outline-none focus:ring-4 focus:ring-forest/10"
        />
      </label>

      {q.isLoading ? (
        <Skeleton className="h-80" />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={q.refetch} />
      ) : !q.data.projects.length ? (
        <Panel>
          <EmptyState icon={Archive} title={search ? "No projects match" : "The archive is empty"} text="Import your department's past projects to make the originality checker useful from day one." action={!search && <Button onClick={() => setImporting(true)}>Import past projects</Button>} />
        </Panel>
      ) : (
        <>
          <p className="mb-3 text-[13px] text-ink-3">{plural(q.data.pagination.total, "project")}</p>
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {q.data.projects.map((p, i) => (
              <motion.li key={p.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.03 }} className="group flex flex-col panel p-5">
                <div className="flex items-start justify-between gap-2 text-[12.5px] text-ink-3">
                  <span>{p.batch || p.year}</span>
                  <button onClick={() => setRemoving(p)} className="grid h-7 w-7 place-items-center rounded-md opacity-0 hover:bg-risk-tint hover:text-risk focus:opacity-100 group-hover:opacity-100" aria-label={`Remove ${p.title}`}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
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
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((x) => x - 1)}>
                Previous
              </Button>
              <Button variant="outline" size="sm" disabled={page >= q.data.pagination.totalPages} onClick={() => setPage((x) => x + 1)}>
                Next
              </Button>
            </div>
          )}
        </>
      )}

      <ImportArchive open={importing} onClose={() => setImporting(false)} />
      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={() => remove.mutate(removing)}
        loading={remove.isPending}
        danger
        title={`Remove “${removing?.title}”?`}
        text="New proposals will no longer be compared with it."
        confirmLabel="Remove"
      />
    </>
  );
}
