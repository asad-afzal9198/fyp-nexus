"use client";

// Results: marks and final score, visible after the coordinator publishes them

import clsx from "clsx";
import { useQuery } from "@tanstack/react-query";
import { Award, Hourglass } from "lucide-react";
import { get } from "@/lib/api";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Bar from "@/components/ui/Bar";
import Badge from "@/components/ui/Badge";
import ProgressRing from "@/components/ui/ProgressRing";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

// The three stages of evaluation
const STAGES = [
  { key: "INTERNAL", label: "Internal (supervisor)" },
  { key: "MID", label: "Mid presentation" },
  { key: "FINAL", label: "Final presentation" },
];

export default function ResultsPage() {
  const q = useQuery({ queryKey: ["student", "results"], queryFn: () => get("/student/results"), retry: false });
  if (q.isLoading) return <DashboardSkeleton />;
  // A 404 only means that the student has no group, so it isn't shown as an error
  if (q.isError && q.error.response?.status !== 404) return <ErrorState error={q.error} onRetry={q.refetch} />;

  const d = q.data;
  if (!d || !d.published) {
    return (
      <>
        <PageHeader title="Results" />
        <Panel>
          <EmptyState icon={Hourglass} title={q.isError ? "No group this session" : "Results aren't published yet"} text={q.isError ? "Results are given per group." : "Your marks appear here once the FYP coordinator publishes them. You'll get a notification."} />
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Results" subtitle="Marked by the evaluation panels at your presentations" />
      <div className="mb-5 grid grid-cols-1 gap-5 md:grid-cols-[auto_1fr]">
        <Panel bodyClassName="flex flex-col items-center gap-2 px-10 py-6">
          {d.complete ? (
            <ProgressRing value={Math.round(d.finalScore ?? 0)} size={150} stroke={13} color="#12392D" label="final score" sublabel="final score" />
          ) : (
            <div className="max-w-[220px] py-4 text-center">
              <Hourglass className="mx-auto h-7 w-7 text-marigold-deep" aria-hidden="true" />
              <p className="mt-3 font-semibold">Not all marks are in yet</p>
              <p className="mt-1 text-[13.5px] text-ink-2">Your final score and rank appear when every stage is marked.</p>
            </div>
          )}
          {d.rank && (
            <Badge tone="marigold">
              <Award className="h-3.5 w-3.5" aria-hidden="true" /> Rank {d.rank} of {d.totalGroups}
            </Badge>
          )}
        </Panel>
        <Panel title="How your score is made">
          <ul className="space-y-4">
            {STAGES.filter((s) => (d.weights?.[s.key] ?? 0) > 0).map((s, i) => {
              const st = d.stages[s.key];
              return (
                <li key={s.key}>
                  <div className="mb-1.5 flex items-center justify-between text-[14px]">
                    <span>
                      {s.label} <span className="text-ink-3">({d.weights[s.key]}%)</span>
                    </span>
                    <span className="num font-semibold">{st ? `${st.percent}%` : "Not marked"}</span>
                  </div>
                  <Bar value={st?.percent || 0} tone="forest" delay={i * 0.1} />
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {d.evaluations.map((e, i) => {
          const criteria = Array.isArray(e.rubric?.criteria) ? e.rubric.criteria : [];
          return (
            <Panel key={i} title={e.rubric?.name || e.type} action={<span className="text-[12.5px] text-ink-3">{e.individual ? "Your individual marks" : `By ${e.evaluator.name}`}</span>}>
              <p className="mb-4">
                <span className="num text-[28px] font-semibold">{e.totalMarks}</span>
                <span className="text-ink-3"> / {e.maxMarks}</span>
              </p>
              <ul className="space-y-3">
                {criteria.map((c) => {
                  const v = e.scores?.[c.name] ?? 0;
                  return (
                    <li key={c.name}>
                      <div className="mb-1 flex justify-between text-[13.5px]">
                        <span className="text-ink-2">{c.name}</span>
                        <span className={clsx("num", v / c.maxMarks < 0.5 && "text-warn")}>
                          {v}/{c.maxMarks}
                        </span>
                      </div>
                      <Bar value={v} max={c.maxMarks} height={6} tone="marigold" />
                    </li>
                  );
                })}
              </ul>
              {e.comments && <p className="mt-4 rounded-tile bg-paper px-3.5 py-2.5 text-[14px] text-ink-2">{e.comments}</p>}
            </Panel>
          );
        })}
      </div>
    </>
  );
}
