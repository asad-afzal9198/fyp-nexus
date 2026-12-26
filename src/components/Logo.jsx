import clsx from "clsx";

// A path with a destination: the journey mark
export default function Logo({ light, className }) {
  return (
    <span className={clsx("inline-flex items-center gap-2.5", className)}>
      <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
        <rect width="30" height="30" rx="8" fill={light ? "rgba(255,255,255,0.1)" : "#12392D"} />
        <path d="M8 21 C 8 13, 22 17, 22 9" fill="none" stroke="#E2A229" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="8" cy="21" r="2.4" fill={light ? "#fff" : "#E6EEEA"} />
        <circle cx="22" cy="9" r="3" fill="#E2A229" />
      </svg>
      <span className={clsx("font-display text-[17px] font-semibold tracking-tight", light ? "text-white" : "text-ink")}>FYP Portal</span>
    </span>
  );
}
