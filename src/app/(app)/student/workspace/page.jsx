"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { FolderKanban } from "lucide-react";
import { useMyGroup } from "@/lib/useMyGroup";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState } from "@/components/ui/States";

// Students reach their workspace through /student/workspace
export default function StudentWorkspace() {
  const q = useMyGroup();
  const router = useRouter();
  const group = q.data?.group;
  useEffect(() => {
    if (group?.supervisorId) router.replace(`/workspace/${group.id}`);
  }, [group, router]);

  if (q.isLoading || group?.supervisorId) return <DashboardSkeleton />;
  return (
    <>
      <PageHeader title="Workspace" />
      <Panel>
        <EmptyState
          icon={FolderKanban}
          title="Your workspace opens when a supervisor accepts your group"
          text="That's where tasks, submissions, meetings and chat with your supervisor live."
          action={<Button href={group ? "/student/supervisors" : "/student/group"}>{group ? "Find a supervisor" : "Form a group"}</Button>}
        />
      </Panel>
    </>
  );
}
