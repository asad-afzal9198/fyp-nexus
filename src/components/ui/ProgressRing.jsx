"use client";

import { motion } from "framer-motion";

// Animated ring that fills to `value` (0–100) when it appears
export default function ProgressRing({ value = 0, size = 132, stroke = 12, color = "#E2A229", track = "#E6EEEA", label, sublabel }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c - (pct / 100) * c }}
          transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
        />
      </svg>
      <div className="absolute text-center" role="img" aria-label={`${pct}% ${sublabel || ""}`}>
        <div className="num text-[34px] font-semibold leading-none">
          {pct}
          <span className="text-lg text-ink-3">%</span>
        </div>
        {label && <div className="mt-1 text-xs text-ink-2">{label}</div>}
      </div>
    </div>
  );
}
