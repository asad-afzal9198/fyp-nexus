"use client";

// Hall of fame: award-winning projects of earlier batches

import clsx from "clsx";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { Trophy, Medal, Users } from "lucide-react";
import { get } from "@/lib/api";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Badge from "@/components/ui/Badge";
import { Select } from "@/components/ui/Field";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

// Colours of the first three places
const PODIUM = {
  1: { ring: "bg-marigold text-ink", label: "1st", height: "md:pt-0" },
  2: { ring: "bg-[#C9CFD6] text-ink", label: "2nd", height: "md:pt-8" },
  3: { ring: "bg-[#D8A47F] text-ink", label: "3rd", height: "md:pt-12" },
};

export default function HallOfFame() {
  const q = useQuery({ queryKey: ["hall-of-fame"], queryFn: () => get("/hall-of-fame") });
  const [batch, setBatch] = useState("");

  const batches = useMemo(() => [...new Set((q.data?.awards || []).map((a) => a.archivedProject.batch || String(a.archivedProject.year)))], [q.data]);
  const current = batch || batches[0];

  if (q.isLoading) return <DashboardSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;

  const inBatch = q.data.awards.filter((a) => (a.archivedProject.batch || String(a.archivedProject.year)) === current);
  const positions = inBatch.filter((a) => a.type === "POSITION").sort((a, b) => a.position - b.position);
  const special = inBatch.filter((a) => a.type === "SPECIAL");
  // Podium order on wide screens: 2nd, 1st, 3rd
  const podium = [2, 1, 3].map((p) => positions.find((a) => a.position === p)).filter(Boolean);

  return (
    <>
      <PageHeader
        title="Hall of Fame"
        subtitle="Top final year projects and special awards"
        actions={
          batches.length > 1 && (
            <Select id="batch" label="Batch" value={current} onChange={(e) => setBatch(e.target.value)}>
              {batches.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </Select>
          )
        }
      />
      {!q.data.awards.length ? (
        <Panel>
          <EmptyState icon={Trophy} title="No awards published yet" text="Winning projects appear here after each batch's results." />
        </Panel>
      ) : (
        <>
          {podium.length > 0 && (
            <div className="mb-8 grid grid-cols-1 items-end gap-4 md:grid-cols-3">
              {podium.map((a, i) => {
                const p = PODIUM[a.position];
                return (
                  <motion.article
                    key={a.id}
                    className={clsx(p.height, a.position === 1 ? "order-first md:order-none" : "")}
                    initial={{ opacity: 0, y: 24 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.15 + (a.position - 1) * 0.15, type: "spring", stiffness: 200, damping: 22 }}
                  >
                    <div className={clsx("rounded-panel border bg-surface p-5", a.position === 1 ? "border-marigold/50 shadow-lift" : "border-line")}>
                      <span className={clsx("num mb-3 grid h-12 w-12 place-items-center rounded-full text-[17px] font-semibold", p.ring)}>{p.label}</span>
                      <h2 className="text-[18px] font-semibold leading-snug">{a.archivedProject.title}</h2>
                      <p className="mt-1.5 line-clamp-3 text-[14px] text-ink-2">{a.archivedProject.abstract}</p>
                      <p className="mt-3 flex items-start gap-1.5 text-[13px] text-ink-2">
                        <Users className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {a.archivedProject.teamMembers.join(", ")}
                      </p>
                      <p className="mt-1 text-[12.5px] text-ink-3">
                        Supervised by {a.archivedProject.supervisorName}, {a.archivedProject.department?.code}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {a.archivedProject.domain && <Badge tone="forest">{a.archivedProject.domain}</Badge>}
                        {a.archivedProject.finalGrade != null && <Badge tone="marigold">{a.archivedProject.finalGrade}%</Badge>}
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          )}

          {special.length > 0 && (
            <Panel title="Special awards">
              <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {special.map((a) => (
                  <li key={a.id} className="flex gap-3 rounded-tile border border-line p-4">
                    <Medal className="h-6 w-6 shrink-0 text-marigold-deep" aria-hidden="true" />
                    <div>
                      <p className="text-[13px] font-medium text-marigold-deep">{a.title}</p>
                      <p className="font-semibold">{a.archivedProject.title}</p>
                      <p className="text-[13px] text-ink-2">{a.archivedProject.teamMembers.join(", ")}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </>
      )}
    </>
  );
}
