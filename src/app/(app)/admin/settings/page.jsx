"use client";

// FYP settings: the rules of a department, such as group size and weights of marks

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, get } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAction } from "@/lib/useAction";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Field";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { ErrorState } from "@/components/ui/States";

// Number settings: key, label, smallest and largest value
const NUMBERS = [
  ["minGroupSize", "Minimum group size", 1, 10],
  ["maxGroupSize", "Maximum group size", 1, 10],
  ["maxGroupsPerSupervisor", "Groups per supervisor (default)", 1, 30],
  ["maxPendingRequests", "Pending requests per group", 1, 10],
  ["requestExpiryDays", "Days before a request expires", 1, 30],
];

export default function SettingsPage() {
  const { user } = useAuth();
  const depts = useQuery({ queryKey: ["departments"], queryFn: () => get("/departments") });
  const [deptId, setDeptId] = useState(user.departmentId || "");
  // Opens the first department if the user has none of their own
  useEffect(() => {
    if (!deptId && depts.data?.departments?.length) setDeptId(depts.data.departments[0].id);
  }, [depts.data, deptId]);

  const q = useQuery({ queryKey: ["admin", "settings", deptId], queryFn: () => get(`/admin/departments/${deptId}/settings`), enabled: !!deptId });
  const [f, setF] = useState(null);
  // Copies the saved settings into the form
  useEffect(() => q.data && setF(q.data.settings), [q.data]);

  // Saves all settings; inputs give text, so they are changed to numbers
  const save = useAction(
    () =>
      api.patch(`/admin/departments/${deptId}/settings`, {
        ...Object.fromEntries(NUMBERS.map(([k]) => [k, Number(f[k])])),
        allowCrossDeptGroups: f.allowCrossDeptGroups,
        allowCrossDeptSupervision: f.allowCrossDeptSupervision,
        similarThreshold: Number(f.similarThreshold),
        duplicateThreshold: Number(f.duplicateThreshold),
        internalWeight: Number(f.internalWeight),
        midWeight: Number(f.midWeight),
        finalWeight: Number(f.finalWeight),
      }),
    { success: "Settings saved", invalidate: [["admin", "settings"]] }
  );

  if (!deptId || q.isLoading || !f) return <DashboardSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;

  return (
    <>
      <PageHeader
        title="FYP settings"
        subtitle={q.data.department.name}
        actions={
          user.role === "SUPER_ADMIN" && (
            <Select
              id="dept"
              label="Department"
              value={deptId}
              onChange={(e) => {
                setF(null);
                setDeptId(e.target.value);
              }}
            >
              {(depts.data?.departments || []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          )
        }
      />
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <Panel title="Groups and supervision">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {NUMBERS.map(([k, label, min, max]) => (
              <Input key={k} label={label} name={k} type="number" min={min} max={max} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
            ))}
          </div>
        </Panel>
        <div className="space-y-5">
          <WeightsPanel f={f} setF={setF} />
          <Panel title="Across departments">
            {[
              ["allowCrossDeptGroups", "Students from other departments in the same institute can join a group together"],
              ["allowCrossDeptSupervision", "Groups can request supervisors from other departments in the institute"],
            ].map(([k, label]) => (
              <label key={k} className="mb-3 flex cursor-pointer items-start gap-3 text-[14.5px] last:mb-0">
                <input type="checkbox" checked={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.checked })} className="mt-1 h-4 w-4 accent-[#12392D]" />
                {label}
              </label>
            ))}
          </Panel>
          <Panel title="Originality thresholds">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input label="Similar from (0 to 1)" name="sim" type="number" step="0.05" min={0.3} max={1} value={f.similarThreshold} onChange={(e) => setF({ ...f, similarThreshold: e.target.value })} />
              <Input label="Likely duplicate from" name="dup" type="number" step="0.05" min={0.5} max={1} value={f.duplicateThreshold} onChange={(e) => setF({ ...f, duplicateThreshold: e.target.value })} />
            </div>
            <p className="mt-2 text-[12.5px] text-ink-3">Proposals are flagged, never rejected automatically.</p>
          </Panel>
        </div>
      </div>
      <Button className="mt-5" onClick={() => save.mutate()} loading={save.isPending}>
        Save settings
      </Button>
    </>
  );
}

// How much each evaluation counts toward the final score
function WeightsPanel({ f, setF }) {
  const parts = [
    ["internalWeight", "Supervisor (internal)", "bg-forest-soft"],
    ["midWeight", "Mid presentation", "bg-marigold"],
    ["finalWeight", "Final presentation", "bg-forest"],
  ];
  const total = parts.reduce((s, [k]) => s + (Number(f[k]) || 0), 0);
  return (
    <Panel title="How marks are weighted" action={<span className={total === 100 ? "text-[13px] text-ok" : "text-[13px] font-medium text-risk"}>Total {total}%</span>}>
      <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-3">
        {parts.map(([k, label]) => (
          <Input key={k} label={`${label}\u00a0%`} name={k} type="number" min={0} max={100} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
        ))}
      </div>
      <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-forest-mist" aria-hidden="true">
        {parts.map(([k, , color]) => (
          <span key={k} className={`${color} transition-all duration-500`} style={{ width: `${Math.min(100, Number(f[k]) || 0)}%` }} />
        ))}
      </div>
      <p className="mt-3 text-[12.5px] text-ink-3">
        Set supervisor (internal) to 0% if all marks come from evaluation panels. Supervisors can never evaluate their own group&apos;s presentation.
      </p>
    </Panel>
  );
}
