"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { prefetchPage, prefetchWorkspaceRoute } from "./prefetch";

// Props for a <Link> that loads its page's data on hover, focus or touch.
// The short delay ignores a pointer that is only passing over the menu.
export function usePrefetchLink() {
  const qc = useQueryClient();
  const router = useRouter();
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const load = (href) => {
    prefetchPage(qc, href);
    if (href === "/student/workspace") prefetchWorkspaceRoute(qc, router);
  };

  return (href) => {
    const cancel = () => clearTimeout(timer.current);
    const start = (delay) => () => {
      cancel();
      timer.current = setTimeout(() => load(href), delay);
    };
    return { onMouseEnter: start(60), onMouseLeave: cancel, onFocus: start(60), onTouchStart: start(0) };
  };
}
