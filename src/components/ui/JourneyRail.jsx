"use client";

import clsx from "clsx";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { STATIONS } from "@/lib/journey";

// The FYP journey as a track of stations.
//  - current: index of the station a group is at (student view)
//  - counts:  number of groups at each station (admin pipeline view)
export default function JourneyRail({ current = 0, counts, className }) {
  const pipeline = Array.isArray(counts);
  const fill = pipeline ? 100 : (current / (STATIONS.length - 1)) * 100;
  const peak = pipeline ? Math.max(1, ...counts) : 1;

  return (
    <div className={clsx("relative", className)}>
      {/* Track (horizontal from md up) */}
      <div className="absolute left-[8.33%] right-[8.33%] top-[18px] hidden h-[3px] rounded-full bg-forest-mist md:block" aria-hidden="true">
        <motion.div
          className={clsx("h-full rounded-full", pipeline ? "bg-forest/25" : "bg-forest")}
          initial={{ width: 0 }}
          animate={{ width: `${fill}%` }}
          transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
        />
      </div>

      <ol className="relative grid grid-cols-3 gap-y-5 md:grid-cols-6">
        {STATIONS.map((s, i) => {
          const done = !pipeline && i < current;
          const here = !pipeline && i === current;
          const count = pipeline ? counts[i] || 0 : null;
          return (
            <motion.li
              key={s.key}
              className="flex flex-col items-center text-center"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 + i * 0.12, duration: 0.35 }}
              aria-current={here ? "step" : undefined}
            >
              <span
                className={clsx(
                  "relative grid h-9 w-9 place-items-center rounded-full border-2 font-display text-sm font-semibold",
                  pipeline && (count > 0 ? "border-forest bg-forest text-white" : "border-line-strong bg-surface text-ink-3"),
                  !pipeline && done && "border-forest bg-forest text-white",
                  !pipeline && here && "border-marigold bg-marigold text-ink",
                  !pipeline && !done && !here && "border-line-strong bg-surface text-ink-3"
                )}
              >
                {pipeline ? count : done ? <Check className="h-4 w-4" aria-hidden="true" /> : i + 1}
                {here && <span className="absolute inset-0 animate-ping rounded-full border-2 border-marigold opacity-40" aria-hidden="true" />}
              </span>
              <span className={clsx("mt-2 text-[12.5px] leading-tight", here ? "font-semibold text-ink" : "text-ink-2")}>{s.label}</span>
              {pipeline && (
                <span className="mt-2 block h-1.5 w-14 overflow-hidden rounded-full bg-forest-mist" aria-hidden="true">
                  <motion.span
                    className="block h-full rounded-full bg-marigold"
                    initial={{ width: 0 }}
                    animate={{ width: `${(count / peak) * 100}%` }}
                    transition={{ delay: 0.4 + i * 0.08, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                  />
                </span>
              )}
              {pipeline && <span className="sr-only">{count} groups</span>}
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}
