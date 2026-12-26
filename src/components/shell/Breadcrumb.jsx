"use client";

import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { navFor } from "@/lib/nav";
import { ROLE_LABEL } from "@/lib/roles";

// Where you are, in the top bar: "Coordination > Users". Uses the sidebar's own labels.
export default function Breadcrumb({ user }) {
  const pathname = usePathname();
  const sections = navFor(user.role);
  let section = ROLE_LABEL[user.role];
  let item = null;
  for (const s of sections) {
    const found = s.items.find((i) => pathname === i.href || pathname.startsWith(i.href + "/"));
    if (found) {
      item = found.label;
      section = s.section || section;
    }
  }
  if (!item && pathname.startsWith("/workspace/")) item = "Project workspace";
  if (!item) return <span />;
  return (
    <p className="flex min-w-0 items-center gap-1.5 text-[13px] text-ink-2">
      <span className="truncate">{section}</span>
      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden="true" />
      <span className="truncate font-medium text-ink">{item}</span>
    </p>
  );
}
