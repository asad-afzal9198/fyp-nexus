"use client";

import { use, useEffect } from "react";
import { useRouter } from "next/navigation";
import { FullPageLoader } from "@/components/ui/Loader";

// Notification links point here; the proposal lives in the workspace
export default function Redirect({ params }) {
  const { groupId } = use(params);
  const router = useRouter();
  useEffect(() => router.replace(`/workspace/${groupId}/proposal`), [groupId, router]);
  return <FullPageLoader />;
}
