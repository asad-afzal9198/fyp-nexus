"use client";

// Originality report: score, similar projects and suggestions

import clsx from "clsx";
import { useState } from "react";
import { ChevronDown, Lightbulb } from "lucide-react";
import ProgressRing from "@/components/ui/ProgressRing";
import Badge from "@/components/ui/Badge";
import { fmtAgo } from "@/lib/format";

// Colour and text for each result
const VERDICT = {
  ORIGINAL: { tone: "ok", label: "Original", color: "#2F8A5A", message: "No close match was found among past or current projects." },
  SIMILAR: { tone: "warn", label: "Similar to existing work", color: "#D27D24", message: "Parts of this idea have been done before. Use the suggestions below to make it clearly different." },
  LIKELY_DUPLICATE: { tone: "risk", label: "Likely duplicate", color: "#C4432E", message: "A very similar project already exists. Change the idea significantly or add the suggested features." },
};

// Shows the AI originality check: score, closest past projects, overlap and suggestions
export default function OriginalityReport({ report }) {
  const v = VERDICT[report.verdict] || VERDICT.ORIGINAL;
  const originality = Math.round((1 - report.score) * 100);
  const matches = Array.isArray(report.matches) ? report.matches : [];
  const suggestions = Array.isArray(report.suggestions) ? report.suggestions : [];
  const aiCompared = matches.some((m) => m.reason);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-5">
        <ProgressRing value={originality} size={112} stroke={10} color={v.color} label="original" sublabel="originality" />
        <div>
          <Badge tone={v.tone} dot>
            {v.label}
          </Badge>
          <p className="mt-2 max-w-md text-[14.5px]">{v.message}</p>
          {report.createdAt && <p className="mt-1 text-[12.5px] text-ink-3">Checked {fmtAgo(report.createdAt)} against past projects and this batch&apos;s proposals.</p>}
        </div>
      </div>

      {matches.length > 0 && (
        <div>
          <h4 className="mb-2 text-[14px] font-semibold">Closest existing projects</h4>
          {!aiCompared && <p className="mb-2 text-[13px] text-ink-3">This check compared wording only, so a reworded idea can be missed. Check again to get the AI comparison.</p>}
          <ul className="divide-y divide-line">
            {matches.slice(0, 5).map((m, i) => (
              <Match key={m.projectId || m.title} m={m} startOpen={i === 0 && m.similarity >= 0.5} />
            ))}
          </ul>
        </div>
      )}

      {(report.overlappingFeatures?.length > 0 || report.newFeatures?.length > 0) && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FeatureList title="Already done before" items={report.overlappingFeatures} tone="warn" />
          <FeatureList title="New in your proposal" items={report.newFeatures} tone="ok" />
        </div>
      )}

      {suggestions.length > 0 && (
        <div className="rounded-tile bg-marigold-tint/60 p-4">
          <h4 className="mb-2 flex items-center gap-2 text-[14px] font-semibold">
            <Lightbulb className="h-4 w-4 text-marigold-deep" aria-hidden="true" /> Ways to make it more original
          </h4>
          <ol className="list-decimal space-y-1.5 pl-5 text-[14px] text-ink-2">
            {suggestions.map((s, i) => (
              <li key={i}>
                {s.title && <strong className="text-ink">{s.title}. </strong>}
                {s.description || s}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

// One existing project; opens to show why it matches and how the two differ
function Match({ m, startOpen }) {
  const [open, setOpen] = useState(startOpen);
  const hasDetails = !!(m.reason || m.abstract);
  const row = (
    <>
      <span className="min-w-0 flex-1 text-[14px]">
        {m.title}{" "}
        <span className="text-[12.5px] text-ink-3">{m.source === "current" ? `this batch${m.group ? `, ${m.group}` : ""}` : m.year ? `completed ${m.year}` : "past project"}</span>
      </span>
      <span className="hidden h-1.5 w-12 shrink-0 overflow-hidden rounded-full bg-forest-mist sm:block" aria-hidden="true">
        <span className={clsx("block h-full rounded-full", m.similarity >= 0.85 ? "bg-risk" : m.similarity >= 0.65 ? "bg-warn" : "bg-forest")} style={{ width: `${Math.round(m.similarity * 100)}%` }} />
      </span>
      <span className="num w-10 shrink-0 text-right text-[13px]">{Math.round(m.similarity * 100)}%</span>
    </>
  );

  if (!hasDetails) return <li className="flex items-center gap-3 py-2">{row}</li>;
  return (
    <li>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-3 rounded-md py-2 text-left hover:bg-paper">
        {row}
        <ChevronDown className={clsx("h-4 w-4 shrink-0 text-ink-3 transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open && <MatchDetails m={m} />}
    </li>
  );
}

// Labels for the parts that were compared
const ASPECT = { purpose: "Purpose", users: "Users", method: "How it works" };

// Why a project matches, and the two ideas side by side
export function MatchDetails({ m }) {
  const comparison = m.comparison || [];
  return (
    <div className="space-y-3 pb-4 pt-1 text-[13.5px]">
      {m.reason && <p className="text-ink-2">{m.reason}</p>}
      {comparison.length > 0 && (
        <table className="w-full table-fixed border-collapse overflow-hidden rounded-tile border border-line text-left">
          <thead className="bg-paper text-[12.5px] text-ink-2">
            <tr>
              <th scope="col" className="w-1/2 border-b border-line px-3 py-2 font-medium">
                This proposal
              </th>
              <th scope="col" className="w-1/2 border-b border-l border-line px-3 py-2 font-medium">
                {m.title}
              </th>
            </tr>
          </thead>
          <tbody>
            {comparison.map((c) => (
              <tr key={c.aspect} className="align-top">
                <td className="border-b border-line px-3 py-2">
                  <span className="block text-[12px] text-ink-3">{ASPECT[c.aspect] || c.aspect}</span>
                  {c.yours}
                </td>
                <td className="border-b border-l border-line px-3 py-2">
                  <span className="block text-[12px] text-ink-3">{ASPECT[c.aspect] || c.aspect}</span>
                  {c.theirs}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {m.shared?.length > 0 && (
        <p className="text-ink-2">
          <span className="font-medium text-ink">Features it already has:</span> {m.shared.join(", ")}
        </p>
      )}
      {m.abstract && (
        <details>
          <summary className="cursor-pointer text-forest">About this project</summary>
          <div className="mt-2 space-y-1.5 text-ink-2">
            <p className="whitespace-pre-line">{m.abstract}</p>
            {m.features?.length > 0 && (
              <p>
                <span className="font-medium text-ink">Features:</span> {m.features.join(", ")}
              </p>
            )}
            {m.techStack?.length > 0 && (
              <p>
                <span className="font-medium text-ink">Technologies:</span> {m.techStack.join(", ")}
              </p>
            )}
          </div>
        </details>
      )}
    </div>
  );
}

// List of new or repeated features
function FeatureList({ title, items = [], tone }) {
  if (!items.length) return null;
  return (
    <div>
      <h4 className="mb-1.5 text-[13px] font-medium text-ink-2">{title}</h4>
      <ul className="space-y-1 text-[14px]">
        {items.map((f) => (
          <li key={f} className="flex gap-2">
            <span className={clsx("mt-2 h-1.5 w-1.5 shrink-0 rounded-full", tone === "ok" ? "bg-ok" : "bg-warn")} aria-hidden="true" />
            {f}
          </li>
        ))}
      </ul>
    </div>
  );
}
