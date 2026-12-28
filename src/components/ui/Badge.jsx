// Small coloured labels for a status

import clsx from "clsx";

const TONES = {
  neutral: "bg-paper text-ink-2 border-line",
  forest: "bg-forest-mist text-forest border-transparent",
  marigold: "bg-marigold-tint text-marigold-deep border-transparent",
  ok: "bg-ok-tint text-ok border-transparent",
  warn: "bg-warn-tint text-warn border-transparent",
  risk: "bg-risk-tint text-risk border-transparent",
};

export default function Badge({ tone = "neutral", children, className, dot }) {
  return (
    <span className={clsx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[12.5px] font-medium", TONES[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />}
      {children}
    </span>
  );
}

// Group health: green / amber / red from the backend
const HEALTH = {
  green: { tone: "ok", label: "On track" },
  amber: { tone: "warn", label: "Needs attention" },
  red: { tone: "risk", label: "At risk" },
};
// Label for the health of a group
export function HealthBadge({ color }) {
  const h = HEALTH[color] || HEALTH.green;
  return (
    <Badge tone={h.tone} dot>
      {h.label}
    </Badge>
  );
}
