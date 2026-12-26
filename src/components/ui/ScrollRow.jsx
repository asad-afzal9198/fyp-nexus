"use client";

import clsx from "clsx";
import { useCallback, useEffect, useRef, useState } from "react";

// A row that scrolls sideways when it doesn't fit: no scrollbar, a soft fade on the
// side with more to see, and the current item (aria-current) scrolled into view.
export default function ScrollRow({ children, className, current, as: Tag = "ul", ...props }) {
  const ref = useRef(null);
  const [edge, setEdge] = useState({ left: false, right: false });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setEdge((e) => (e.left === left && e.right === right ? e : { left, right }));
  }, []);

  useEffect(() => {
    const el = ref.current;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [measure]);

  // Only this row moves; scrollIntoView would also move the page
  useEffect(() => {
    const el = ref.current;
    const item = el.querySelector("[aria-current]");
    if (item) {
      const row = el.getBoundingClientRect();
      const box = item.getBoundingClientRect();
      if (box.left < row.left + 32 || box.right > row.right - 32) el.scrollLeft += box.left - row.left - (row.width - box.width) / 2;
    }
    measure();
  }, [current, measure]);

  const mask = `linear-gradient(to right, ${edge.left ? "transparent, #000 36px" : "#000, #000"}, ${edge.right ? "#000 calc(100% - 36px), transparent" : "#000"})`;
  return (
    <Tag ref={ref} onScroll={measure} style={edge.left || edge.right ? { maskImage: mask, WebkitMaskImage: mask } : undefined} className={clsx("no-scrollbar flex overflow-x-auto overflow-y-hidden", className)} {...props}>
      {children}
    </Tag>
  );
}
