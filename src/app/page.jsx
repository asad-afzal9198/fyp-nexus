"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { ROLE_HOME } from "@/lib/roles";
import { FullPageLoader } from "@/components/ui/Loader";

// "/" just sends people where they belong
export default function Home() {
  const { user, status } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (status === "guest") router.replace("/login");
    if (status === "authenticated") router.replace(ROLE_HOME[user.role] || "/notifications");
  }, [status, user, router]);
  return <FullPageLoader />;
}
