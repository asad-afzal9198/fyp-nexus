// What the user sees while data is loading

import clsx from "clsx";

// One grey shape in the place of the content
export function Skeleton({ className }) {
  return (
    <div className={clsx("relative overflow-hidden rounded-tile bg-line/60", className)} aria-hidden="true">
      <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/60 to-transparent" />
    </div>
  );
}

// Loader for the whole screen
export function FullPageLoader({ label = "Loading" }) {
  return (
    <div className="grid min-h-screen place-items-center bg-paper" role="status" aria-label={label}>
      <div className="flex items-center gap-1.5">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="h-2.5 w-2.5 rounded-full bg-forest"
            style={{ animation: `pulse 1s ${i * 0.15}s infinite ease-in-out` }}
          />
        ))}
      </div>
      <style>{`@keyframes pulse{0%,100%{opacity:.25;transform:scale(.8)}50%{opacity:1;transform:scale(1)}}`}</style>
    </div>
  );
}

// Grey version of a dashboard
export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-9 w-72" />
      <Skeleton className="h-28 w-full" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Skeleton className="h-36" />
        <Skeleton className="h-36" />
        <Skeleton className="h-36" />
      </div>
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
