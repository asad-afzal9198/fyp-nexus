import clsx from "clsx";
import { Sparkles } from "lucide-react";

// AI risk score (0-1) with the main reasons behind it. Renders nothing
// until the AI service has scored the group.
export default function RiskNote({ score, reasons = [], className }) {
  if (typeof score !== "number") return null;
  const pct = Math.round(score * 100);
  const tone = score >= 0.65 ? "bg-risk-tint text-risk" : score >= 0.35 ? "bg-warn-tint text-warn" : "bg-ok-tint text-ok";
  const label = score >= 0.65 ? "High" : score >= 0.35 ? "Medium" : "Low";
  return (
    <div className={clsx("rounded-tile bg-paper px-3 py-2.5 text-[13px]", className)}>
      <p className="flex items-center gap-1.5 font-medium text-ink-2">
        <Sparkles className="h-3.5 w-3.5 text-marigold-deep" aria-hidden="true" />
        AI risk
        <span className={clsx("rounded-full px-2 py-0.5 text-[12px] font-semibold", tone)}>
          {label}, {pct}%
        </span>
      </p>
      {reasons?.length > 0 && (
        <ul className="mt-1.5 space-y-0.5 text-ink-2">
          {reasons.map((r) => (
            <li key={r} className="flex gap-2">
              <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-ink-3" aria-hidden="true" />
              {r}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
