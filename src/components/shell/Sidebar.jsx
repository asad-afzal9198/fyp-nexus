"use client";

// Menu on the left; its links depend on the role

import clsx from "clsx";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { LogOut } from "lucide-react";
import { navFor } from "@/lib/nav";
import { ROLE_LABEL } from "@/lib/roles";
import { useAuth } from "@/lib/auth";
import { usePrefetchLink } from "@/lib/usePrefetchLink";
import { Avatar } from "@/components/ui/Avatar";
import Logo from "@/components/Logo";

export default function Sidebar({ onNavigate }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const sections = navFor(user.role);
  const prefetch = usePrefetchLink();
  const nav = useRef(null);

  // Long menus: make sure the current page's item is visible after a reload
  useEffect(() => {
    const el = nav.current;
    const item = el?.querySelector("[aria-current=page]");
    if (!item) return;
    const box = item.getBoundingClientRect();
    const area = el.getBoundingClientRect();
    if (box.top < area.top || box.bottom > area.bottom) el.scrollTop += box.top - area.top - area.height / 2;
  }, [pathname]);

  return (
    <div className="flex h-full flex-col bg-forest text-white">
      <div className="px-5 pb-4 pt-5">
        <Logo light />
      </div>

      <nav ref={nav} className="scrollbar-dark flex-1 space-y-6 overflow-y-auto px-3 py-2" aria-label="Main">
        {sections.map((sec, si) => (
          <div key={si}>
            {sec.section && <p className="mb-1.5 px-3 text-[12px] font-medium text-white/60">{sec.section}</p>}
            <ul className="space-y-0.5">
              {sec.items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(item.href + "/");
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      {...prefetch(item.href)}
                      aria-current={active ? "page" : undefined}
                      className={clsx(
                        "relative flex items-center gap-3 rounded-tile px-3 py-2 text-[14px] transition-colors",
                        active ? "text-white" : "text-white/70 hover:bg-white/5 hover:text-white"
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="nav-active"
                          className="absolute inset-0 rounded-tile bg-white/10"
                          transition={{ type: "spring", stiffness: 420, damping: 34 }}
                          aria-hidden="true"
                        />
                      )}
                      {active && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-marigold" aria-hidden="true" />}
                      <Icon className="relative h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                      <span className="relative">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-1 rounded-tile">
          <Link href="/account" onClick={onNavigate} className="flex min-w-0 flex-1 items-center gap-3 rounded-tile px-2 py-2 hover:bg-white/5" title="Account and password">
            <Avatar name={user.name} src={user.avatarUrl} size={36} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-medium" title={user.name}>
                {user.name}
              </p>
              <p className="truncate text-[12.5px] text-white/60">
                {ROLE_LABEL[user.role]}
                {user.department?.code ? `, ${user.department.code}` : ""}
              </p>
            </div>
          </Link>
          <button onClick={logout} className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-white/60 hover:bg-white/10 hover:text-white" aria-label="Sign out" title="Sign out">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
