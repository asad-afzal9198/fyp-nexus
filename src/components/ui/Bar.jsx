"use client";

import clsx from "clsx";
import { motion } from "framer-motion";

// Horizontal bar that grows to `value` of `max`
export default function Bar({ value, max = 100, tone = "forest", height = 8, className, delay = 0 }) {
  const pct = max ? Math.min(100, (value / max) * 100) : 0;
  const color = { forest: "bg-forest", marigold: "bg-marigold", ok: "bg-ok", warn: "bg-warn", risk: "bg-risk" }[tone];
  return (
    <div className={clsx("w-full overflow-hidden rounded-full bg-forest-mist", className)} style={{ height }} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <motion.div
        className={clsx("h-full rounded-full", color)}
        initial={{ width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: 0.15 + delay }}
      />
    </div>
  );
}
