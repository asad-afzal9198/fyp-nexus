"use client";

import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/Loader";

// Charts pull in a large library, so it's downloaded only when one is needed.
// next/dynamic isn't used because React holds its placeholder on screen for about
// 300 ms even when the code is already here; this shows a loaded chart at once.
function lazyChart(load, height) {
  let Chart = null;
  return function LazyChart(props) {
    const [, setReady] = useState(!!Chart);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
      if (Chart) return setReady(true);
      let active = true;
      load()
        .then((component) => {
          Chart = component;
          if (active) setReady(true);
        })
        .catch(() => active && setFailed(true));
      return () => {
        active = false;
      };
    }, []);
    if (Chart) return <Chart {...props} />;
    if (failed) return <p className="py-10 text-center text-sm text-ink-3">This chart couldn&apos;t load. Refresh the page to try again.</p>;
    return (
      <div style={{ height }}>
        <Skeleton className="h-full" />
      </div>
    );
  };
}

export const DomainBars = lazyChart(() => import("./DomainBars").then((m) => m.default), 200);
export const TrendLines = lazyChart(() => import("./TrendLines").then((m) => m.default), 280);
export const DepartmentBars = lazyChart(() => import("./DepartmentBars").then((m) => m.default), 260);
export const ShareDonut = lazyChart(() => import("./ContributionCharts").then((m) => m.ShareDonut), 240);
export const TaskBars = lazyChart(() => import("./ContributionCharts").then((m) => m.TaskBars), 280);
