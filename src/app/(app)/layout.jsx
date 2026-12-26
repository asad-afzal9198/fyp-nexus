"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { canOpen, ROLE_HOME } from "@/lib/roles";
import AppShell from "@/components/shell/AppShell";
import FirstPassword from "@/components/FirstPassword";
import { FullPageLoader } from "@/components/ui/Loader";

// Every signed-in page: requires login and the right role for the area
export default function AppLayout({ children }) {
  const { user, status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const allowed = user && canOpen(user.role, pathname);

  useEffect(() => {
    if (status === "guest") router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    if (status === "authenticated" && !allowed) router.replace(ROLE_HOME[user.role]);
  }, [status, allowed, user, pathname, router]);

  if (status !== "authenticated" || !allowed) return <FullPageLoader />;
  if (user.mustChangePassword) return <FirstPassword />;
  return <AppShell>{children}</AppShell>;
}
