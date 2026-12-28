"use client";

// Frame around every signed-in page: sidebar, top bar and the page itself

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { Menu, X } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { warmUp } from "@/lib/prefetch";
import Sidebar from "./Sidebar";
import Breadcrumb from "./Breadcrumb";
import NotificationBell from "./NotificationBell";
import Logo from "@/components/Logo";

export default function AppShell({ children }) {
  const [drawer, setDrawer] = useState(false);
  const pathname = usePathname();
  // Closes the phone menu when another page opens
  useEffect(() => setDrawer(false), [pathname]);

  const { user } = useAuth();
  const qc = useQueryClient();
  const router = useRouter();
  useEffect(() => {
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 500)); // Safari has no idle callback
    const cancel = window.cancelIdleCallback || clearTimeout;
    const id = idle(() => warmUp(qc, user.role, router), { timeout: 2000 });
    return () => cancel(id);
  }, [qc, user.role, router]);

  return (
    <div data-app-shell className="min-h-screen lg:pl-[248px]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-tile focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-[248px] lg:block">
        <Sidebar />
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {drawer && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-forest-deep/50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)} />
            <motion.aside
              className="fixed inset-y-0 left-0 z-50 w-[272px] lg:hidden"
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: "spring", stiffness: 380, damping: 36 }}
            >
              <Sidebar onNavigate={() => setDrawer(false)} />
              <button onClick={() => setDrawer(false)} className="absolute right-3 top-4 grid h-9 w-9 place-items-center rounded-md text-white/70 hover:bg-white/10" aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line bg-paper/85 px-4 backdrop-blur sm:px-6 lg:px-10">
        <div className="flex items-center gap-2 lg:hidden">
          <button onClick={() => setDrawer(true)} className="grid h-10 w-10 place-items-center rounded-tile text-ink-2 hover:bg-forest-mist/60" aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <Logo />
        </div>
        <div className="hidden min-w-0 lg:block">
          <Breadcrumb user={user} />
        </div>
        <NotificationBell />
      </header>

      <main id="main" className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
        {children}
      </main>
    </div>
  );
}
