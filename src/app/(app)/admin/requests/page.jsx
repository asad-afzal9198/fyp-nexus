"use client";

// Formal requests of groups, for example a new deadline or another supervisor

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

export default function AdminRequests() {
  const [status, setStatus] = useState("PENDING");
  const q = useQuery({ queryKey: ["requests", "admin", status], queryFn: () => get("/admin/change-requests", { status }) });
  return (
    <>
      <PageHeader title="Requests" subtitle="Milestone extensions, members leaving groups and supervisor changes. Every decision is recorded." />
      <StatusTabs value={status} onChange={setStatus} />
      {q.isLoading ? (
        <DashboardSkeleton />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={q.refetch} />
      ) : !q.data.requests.length ? (
        <Panel>
          <EmptyState icon={GitPullRequestArrow} title={status === "PENDING" ? "No requests waiting" : "Nothing here"} text={status === "PENDING" ? "Requests that need your decision appear here." : "Requests with this answer appear here."} />
        </Panel>
      ) : (
        <RequestList requests={q.data.requests} showGroup decideBase="/admin" invalidate={[["admin"]]} />
      )}
    </>
  );
}
