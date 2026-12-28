"use client";

// All groups of a session: search them, change their stage and archive them

import Link from "next/link";
import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Search, Users } from "lucide-react";
import { api, get } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import { STATUS_LABEL } from "@/lib/journey";
import { fmtAgo, plural } from "@/lib/format";
import { useSessionPicker } from "@/components/admin/SessionPicker";
import { Table, Td, Tr } from "@/components/admin/Table";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Bar from "@/components/ui/Bar";
import { HealthBadge } from "@/components/ui/Badge";
import { Select } from "@/components/ui/Field";
import { ConfirmDialog } from "@/components/ui/Modal";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

// The stages that the coordinator may choose
const STAGES = ["IN_DEVELOPMENT", "MID_EVALUATION", "FINAL_EVALUATION", "COMPLETED"];

export default function AdminGroups() {
  const sp = useSessionPicker();
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [bulk, setBulk] = useState(null);
  const params = { sessionId: sp.sessionId, ...(status && { status }), ...(search && { search }) };
  const q = useQuery({ queryKey: ["admin", "groups", params], queryFn: () => get("/admin/groups", params), enabled: !!sp.sessionId, placeholderData: keepPreviousData });
  // Changes the stage of one group
  const setStage = useAction(({ id, status }) => api.patch(`/admin/groups/${id}/status`, { status }), { success: "Stage updated", invalidate: [["admin"]] });
  // Moves all groups with an approved proposal to one stage
  const advance = useAction((s) => api.post(`/admin/sessions/${sp.sessionId}/advance-groups`, { status: s }), { invalidate: [["admin"]], onSuccess: () => setBulk(null) });
  const archive = useAction((id) => api.post(`/admin/groups/${id}/archive`), { success: "Group archived", invalidate: [["admin"]] });

  if (sp.loading || (sp.sessionId && q.isLoading)) return <DashboardSkeleton />;
  if (sp.empty) return <Panel><EmptyState icon={Users} title="No sessions yet" action={<Button href="/admin/sessions">Create a session</Button>} /></Panel>;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const groups = q.data?.groups || [];

  return (
    <>
      <PageHeader title="Groups" subtitle={`${plural(groups.length, "group")} in ${q.data?.session.name || "this session"}`} actions={sp.picker} />

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Search groups</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by group or project title" className="h-10 w-full rounded-tile border border-line-strong bg-surface pl-10 pr-3 text-[15px] focus:border-forest focus:outline-none focus:ring-4 focus:ring-forest/10" />
        </label>
        <Select id="status" label="Stage" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All stages</option>
          {Object.entries(STATUS_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select id="bulk" label="Move all to" value="" onChange={(e) => e.target.value && setBulk(e.target.value)}>
          <option value="">Choose stage</option>
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </Select>
      </div>

      <Panel bodyClassName="p-0">
        {groups.length === 0 ? (
          <EmptyState icon={Users} title="No groups match" text="Try another search, or choose a different stage or session." />
        ) : (
          <Table head={["Group", "Supervisor", "Members", "Progress", "Health", "Stage", ""]} minWidth={900}>
            {groups.map((g) => (
              <Tr key={g.id}>
                <Td first>
                  <Link href={`/workspace/${g.id}`} className="line-clamp-2 min-w-[190px] font-medium hover:text-forest hover:underline">
                    {g.projectTitle || g.name}
                  </Link>
                  <p className="text-[12.5px] text-ink-3">
                    {g.name}, active {fmtAgo(g.lastActivityAt)}
                  </p>
                </Td>
                <Td>{g.supervisor?.name || <span className="text-warn">None</span>}</Td>
                <Td className="text-[13px] text-ink-2">{g.members.map((m) => m.user.name.split(" ")[0]).join(", ")}</Td>
                <Td>
                  <div className="flex w-28 items-center gap-2">
                    <Bar value={g.progress} height={6} />
                    <span className="num text-[13px]">{g.progress}%</span>
                  </div>
                </Td>
                <Td>
                  <HealthBadge color={g.statusColor} />
                </Td>
                <Td>
                  {[...STAGES, "PROPOSAL_SUBMITTED"].includes(g.status) || g.status === "REVISION_REQUIRED" ? (
                    <select
                      aria-label={`Stage for ${g.name}`}
                      value={STAGES.includes(g.status) ? g.status : ""}
                      onChange={(e) => e.target.value && setStage.mutate({ id: g.id, status: e.target.value })}
                      className="h-8 rounded-md border border-line-strong bg-surface px-2 text-[13px]"
                    >
                      {!STAGES.includes(g.status) && <option value="">{STATUS_LABEL[g.status]}</option>}
                      {STAGES.map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABEL[s]}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-[13px] text-ink-2">{STATUS_LABEL[g.status]}</span>
                  )}
                </Td>
                <Td last>
                  {g.status === "COMPLETED" && (
                    <Button size="sm" variant="outline" onClick={() => archive.mutate(g.id)} loading={archive.isPending && archive.variables === g.id}>
                      Archive
                    </Button>
                  )}
                </Td>
              </Tr>
            ))}
          </Table>
        )}
      </Panel>

      <ConfirmDialog
        open={!!bulk}
        onClose={() => setBulk(null)}
        onConfirm={() => advance.mutate(bulk)}
        loading={advance.isPending}
        title={`Move all groups to ${STATUS_LABEL[bulk] || ""}?`}
        text="Only groups with an approved proposal are moved. Use this when a whole batch starts mid or final evaluations."
        confirmLabel="Move groups"
      />
    </>
  );
}
