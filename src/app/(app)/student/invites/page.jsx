"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { FullPageLoader } from "@/components/ui/Loader";

// Invitations are shown on the group page
export default function InvitesRedirect() {
  const router = useRouter();
  useEffect(() => router.replace("/student/group"), [router]);
  return <FullPageLoader />;
}
