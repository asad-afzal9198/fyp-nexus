"use client";

// Supervisor profile: designation, research areas, bio and GitHub username

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, get } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Bar from "@/components/ui/Bar";
import { Input, Textarea, ChipsInput } from "@/components/ui/Field";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { ErrorState } from "@/components/ui/States";

export default function SupervisorProfile() {
  const q = useQuery({ queryKey: ["supervisor", "profile"], queryFn: () => get("/supervisor/profile") });
  const [f, setF] = useState(null);
  // Copies the saved profile into the form
  useEffect(() => {
    if (q.data && !f) {
      const p = q.data.user.supervisorProfile || {};
      setF({ designation: p.designation || "", bio: p.bio || "", researchAreas: p.researchAreas || [], githubUsername: q.data.user.githubUsername || "" });
    }
  }, [q.data, f]);
  const save = useAction(
    () => api.patch("/supervisor/profile", { designation: f.designation.trim() || undefined, bio: f.bio.trim() || undefined, researchAreas: f.researchAreas, githubUsername: f.githubUsername.trim() || null }),
    { success: "Profile saved", invalidate: [["supervisor"]] }
  );

  if (q.isLoading || !f) return <DashboardSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const { capacity } = q.data;

  return (
    <>
      <PageHeader title="Your profile" subtitle="Students see this in the supervisor directory" />
      <div className="grid grid-cols-1 max-w-5xl gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Panel>
          <div className="space-y-4">
            <Input label="Designation" name="designation" value={f.designation} onChange={(e) => setF({ ...f, designation: e.target.value })} placeholder="e.g. Assistant Professor" />
            <ChipsInput label="Research areas" id="areas" values={f.researchAreas} onChange={(v) => setF({ ...f, researchAreas: v })} max={15} placeholder="Type an area and press Enter" hint="Students filter the directory by these, and the AI uses them to recommend you." />
            <Textarea label="About you" name="bio" value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} maxLength={1000} placeholder="The kinds of projects you like to supervise" />
            <Input label="GitHub username (optional)" name="gh" value={f.githubUsername} onChange={(e) => setF({ ...f, githubUsername: e.target.value })} />
            <Button onClick={() => save.mutate()} loading={save.isPending}>
              Save profile
            </Button>
          </div>
        </Panel>
        <Panel title="Capacity" className="self-start">
          <p className="num text-[32px] font-semibold leading-none">
            {capacity.current}
            <span className="text-lg text-ink-3"> / {capacity.max}</span>
          </p>
          <p className="mb-3 mt-1 text-sm text-ink-2">groups supervised</p>
          <Bar value={capacity.current} max={capacity.max} tone={capacity.available ? "forest" : "warn"} />
          <p className="mt-3 text-[13px] text-ink-3">Your limit is set by the FYP coordinator.</p>
        </Panel>
      </div>
    </>
  );
}
