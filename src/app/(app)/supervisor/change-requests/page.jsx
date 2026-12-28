"use client";

// Formal requests from the supervisor's own groups

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { GitPullRequestArrow } from "lucide-react";
import { get } from "@/lib/api";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";
import RequestList from "@/components/requests/RequestList";
import StatusTabs from "@/components/requests/StatusTabs";

export default function SupervisorChangeRequests() {
  const [status, setStatus] = useState("PENDING");
  const q = useQuery({ queryKey: ["requests", "supervisor", status], queryFn: () => get("/supervisor/change-requests", { status }) });
  return (
    <>
      <PageHeader title="Group requests" subtitle="You decide task deadline extensions. Other requests from your groups go to the FYP coordinator; you can follow them here." />
      <StatusTabs value={status} onChange={setStatus} />
      {q.isLoading ? (
        <DashboardSkeleton />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={q.refetch} />
      ) : !q.data.requests.length ? (
        <Panel>
          <EmptyState icon={GitPullRequestArrow} title="No requests here" text="Deadline extensions and other requests from your groups appear here." />
        </Panel>
      ) : (
        <RequestList requests={q.data.requests} showGroup decideBase="/supervisor" invalidate={[["supervisor"]]} />
      )}
    </>
  );
}
