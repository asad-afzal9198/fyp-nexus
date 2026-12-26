"use client";

import clsx from "clsx";
import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";

// Number that counts up once when it first renders
export function CountUp({ value = 0, duration = 900 }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  const started = useRef(false);
  useEffect(() => {
    if (reduce || started.current) {
      setShown(value);
      return;
    }
    started.current = true;
    const start = performance.now();
    let frame;
    const tick = (t) => {
      const p = Math.min(1, (t - start) / duration);
      setShown(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration, reduce]);
  return <>{shown}</>;
}

// A figure with a label. `tone` colours the figure for status numbers.
export function Stat({ label, value, suffix, hint, tone, icon: Icon, className }) {
  const color = { ok: "text-ok", warn: "text-warn", risk: "text-risk", marigold: "text-marigold-deep" }[tone] || "text-ink";
  const chip = { ok: "bg-ok-tint text-ok", warn: "bg-warn-tint text-warn", risk: "bg-risk-tint text-risk", marigold: "bg-marigold-tint text-marigold-deep" }[tone] || "bg-forest-mist text-forest";
  return (
    <div className={clsx("panel flex flex-col p-4", className)}>
      <div className={clsx("flex items-start justify-between gap-2 text-[13px] leading-snug text-ink-2", Icon ? "min-h-9" : "flex-1")}>
        <span>{label}</span>
        {Icon && (
          <span className={clsx("grid h-8 w-8 shrink-0 place-items-center rounded-lg", chip)}>
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        )}
      </div>
      <div className={clsx("num mt-2 text-[30px] font-semibold leading-none", color)}>
        {typeof value === "number" ? <CountUp value={value} /> : value ?? "—"}
        {suffix && <span className="ml-0.5 text-base text-ink-3">{suffix}</span>}
      </div>
      {hint && <div className="mt-1.5 text-[12.5px] text-ink-3">{hint}</div>}
    </div>
  );
}
