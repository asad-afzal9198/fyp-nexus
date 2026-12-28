"use client";

// Animated journey on the login page

import { motion, useReducedMotion } from "framer-motion";

// Login page illustration: the FYP journey drawn as one path,
// with each station lighting up as the line reaches it.
const STOPS = [
  { x: 70, y: 60, label: "Form your group", side: "right" },
  { x: 350, y: 140, label: "Find a supervisor", side: "left" },
  { x: 90, y: 230, label: "Get the proposal approved", side: "right" },
  { x: 350, y: 320, label: "Build and track progress", side: "left" },
  { x: 90, y: 410, label: "Defend at evaluation", side: "right" },
  { x: 330, y: 490, label: "Join the project archive", side: "left" },
];
const PATH =
  "M70 60 C 70 140, 350 70, 350 140 C 350 215, 90 160, 90 230 C 90 300, 350 250, 350 320 C 350 390, 90 340, 90 410 C 90 480, 330 420, 330 490";
// Length of the drawing animation in seconds
const DRAW = 3.2;

export default function JourneyHero() {
  const reduce = useReducedMotion();
  return (
    <svg viewBox="0 0 440 550" className="h-auto w-full max-w-[440px]" role="img" aria-label="The final year project journey, from forming a group to the project archive">
      {/* Faint full route */}
      <path d={PATH} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="3" strokeDasharray="2 9" strokeLinecap="round" />
      {/* Route drawn in marigold */}
      <motion.path
        d={PATH}
        fill="none"
        stroke="#E2A229"
        strokeWidth="3"
        strokeLinecap="round"
        initial={{ pathLength: reduce ? 1 : 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: DRAW, ease: "easeInOut", delay: 0.4 }}
      />
      {STOPS.map((s, i) => {
        const at = 0.4 + (DRAW * i) / (STOPS.length - 1);
        const last = i === STOPS.length - 1;
        return (
          <g key={s.label}>
            <motion.circle
              cx={s.x}
              cy={s.y}
              r="11"
              fill="#12392D"
              stroke="#E2A229"
              strokeWidth="3"
              initial={{ scale: reduce ? 1 : 0.4, opacity: reduce ? 1 : 0.3 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: at, type: "spring", stiffness: 260, damping: 14 }}
              style={{ transformOrigin: `${s.x}px ${s.y}px` }}
            />
            <motion.circle
              cx={s.x}
              cy={s.y}
              r="4"
              fill="#E2A229"
              initial={{ opacity: reduce ? 1 : 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: at + 0.1 }}
            />
            {last && !reduce && (
              <motion.circle
                cx={s.x}
                cy={s.y}
                r="11"
                fill="none"
                stroke="#E2A229"
                strokeWidth="2"
                initial={{ scale: 1, opacity: 0 }}
                animate={{ scale: [1, 2.2], opacity: [0.7, 0] }}
                transition={{ delay: at + 0.3, duration: 1.8, repeat: Infinity, repeatDelay: 1.2 }}
                style={{ transformOrigin: `${s.x}px ${s.y}px` }}
              />
            )}
            <motion.text
              x={s.side === "right" ? s.x + 24 : s.x - 24}
              y={s.y + 5}
              textAnchor={s.side === "right" ? "start" : "end"}
              className="font-sans"
              fontSize="15"
              fill="rgba(255,255,255,0.92)"
              initial={{ opacity: reduce ? 1 : 0, x: reduce ? 0 : s.side === "right" ? -6 : 6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: at + 0.05, duration: 0.4 }}
            >
              {s.label}
            </motion.text>
          </g>
        );
      })}
    </svg>
  );
}
