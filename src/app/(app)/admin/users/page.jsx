"use client";

// Users: add, import, export, activate and delete accounts, and make password links

import clsx from "clsx";
import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Search, UserPlus, KeyRound, UserX, UserCheck, UserCog, FileSpreadsheet, Download, Trash2 } from "lucide-react";
import ImportUsers from "@/components/admin/ImportUsers";
import ExportUsers from "@/components/admin/ExportUsers";
import PasswordLinks from "@/components/admin/PasswordLinks";
import { ConfirmDialog } from "@/components/ui/Modal";
import { api, get } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAction } from "@/lib/useAction";
import { ROLE_LABEL } from "@/lib/roles";
import { fmtAgo } from "@/lib/format";
import { Table, Td, Tr } from "@/components/admin/Table";
import DepartmentSelect from "@/components/admin/DepartmentSelect";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Modal from "@/components/ui/Modal";
import { Input, Select, SelectField, ChipsInput } from "@/components/ui/Field";
import { Avatar } from "@/components/ui/Avatar";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

// Which accounts each role may create
const CREATABLE = { SUPER_ADMIN: ["STUDENT", "SUPERVISOR", "DEPT_ADMIN", "HOD", "DEAN", "RECTOR"], DEPT_ADMIN: ["STUDENT", "SUPERVISOR"] };

export default function UsersPage() {
  const { user } = useAuth();
  const [role, setRole] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [issued, setIssued] = useState(null); // a new password, or password links that were just made
  const [noPassword, setNoPassword] = useState(false);
  const [selected, setSelected] = useState([]);
  const [bulkConfirm, setBulkConfirm] = useState(null); // "selected" or "waiting"
  const [deleting, setDeleting] = useState(null); // a user, or "selected"
  const params = { page, limit: 20, ...(role && { role }), ...(search && { search }), ...(noPassword && { noPassword: "true" }) };
  const q = useQuery({ queryKey: ["admin", "users", params], queryFn: () => get("/admin/users", params), placeholderData: keepPreviousData });

  const [deactivating, setDeactivating] = useState(null);
  // Activates or deactivates an account
  const toggle = useAction(({ id, isActive }) => api.patch(`/admin/users/${id}/status`, { isActive }), { invalidate: [["admin"]], onSuccess: () => setDeactivating(null) });
  // The person's current password keeps working until they use the link, so this needs no confirmation
  const sendLink = useAction((u) => api.post(`/admin/users/${u.id}/password-link`), {
    onSuccess: (d, u) => setIssued({ accounts: [{ name: u.name, email: u.email, link: d.link }], emailed: d.emailed }),
  });
  // Makes password links for many people at once
  const sendMany = useAction((body) => api.post("/admin/users/password-links", body), {
    onSuccess: (d) => {
      setBulkConfirm(null);
      setSelected([]);
      if (d.accounts.length) setIssued({ accounts: d.accounts, emailed: d.emailing, skipped: d.skipped });
      else toast.error(d.skipped ? "Those accounts are deactivated. Activate them first." : "Everyone has already changed their password");
    },
    onError: () => setBulkConfirm(null),
  });

  // Deletes one account
  const removeOne = useAction((u) => api.delete(`/admin/users/${u.id}`), { invalidate: [["admin", "users"]], onSuccess: () => setDeleting(null), onError: () => setDeleting(null) });
  // Deletes all selected accounts; people with activity are kept
  const removeMany = useAction(() => api.post("/admin/users/delete", { userIds: selected }), {
    success: (d) => (d.kept.length ? `${d.deleted} deleted. ${d.kept.length} kept because they have activity; deactivate those instead.` : `${d.deleted} accounts deleted`),
    invalidate: [["admin", "users"]],
    onSuccess: () => {
      setSelected([]);
      setDeleting(null);
    },
  });

  if (q.isLoading) return <DashboardSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const { users, pagination } = q.data;

  return (
    <>
      <PageHeader
        title="Users"
        subtitle={`${pagination.total} account${pagination.total === 1 ? "" : "s"}`}
        actions={
          <>
            {user.role === "SUPER_ADMIN" && (
              <Button variant="outline" onClick={() => setExporting(true)}>
                <Download className="h-4 w-4" aria-hidden="true" /> Export to Excel
              </Button>
            )}
            <Button variant="outline" onClick={() => setImporting(true)}>
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" /> Import from Excel
            </Button>
            <Button onClick={() => setCreating(true)}>
              <UserPlus className="h-4 w-4" aria-hidden="true" /> Add user
            </Button>
          </>
        }
      />
      <p className="mb-4 text-[13px] text-ink-3">New accounts get a password that is shown once. People can change it after signing in. If someone can't sign in, use the key button to send them a password link.</p>
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Search users</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name, email or roll number"
            className="h-10 w-full rounded-tile border border-line-strong bg-surface pl-10 pr-3 text-[15px] focus:border-forest focus:outline-none focus:ring-4 focus:ring-forest/10"
          />
        </label>
        <Select
          id="role"
          label="Role"
          value={role}
          onChange={(e) => {
            setRole(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All roles</option>
          {CREATABLE[user.role].map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </Select>
        <button
          onClick={() => {
            setNoPassword((v) => !v);
            setPage(1);
          }}
          aria-pressed={noPassword}
          className={clsx("h-9 self-start rounded-full border px-3.5 md:self-auto text-[13px] transition-colors", noPassword ? "border-forest bg-forest text-white" : "border-line-strong bg-surface text-ink-2 hover:border-forest/50")}
        >
          Password not changed
        </button>
      </div>

      {noPassword && pagination.total > 0 && selected.length === 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-panel border border-line bg-surface px-4 py-2.5 text-sm text-ink-2">
          <span className="flex-1">These people haven&apos;t changed the password they were given.</span>
          <Button size="sm" onClick={() => setBulkConfirm("waiting")}>
            <KeyRound className="h-4 w-4" aria-hidden="true" /> Send all of them a new link
          </Button>
        </div>
      )}

      {selected.length > 0 && (
        <div className="sticky top-[72px] z-10 mb-3 flex flex-wrap items-center gap-3 rounded-panel border border-forest/30 bg-forest-mist px-4 py-2.5 text-sm">
          <span className="font-medium">{selected.length} selected</span>
          <Button size="sm" onClick={() => setBulkConfirm("selected")}>
            <KeyRound className="h-4 w-4" aria-hidden="true" /> Send password links
          </Button>
          <Button size="sm" variant="outline" onClick={() => setDeleting("selected")}>
            <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected([])}>
            Clear
          </Button>
        </div>
      )}

      <Panel bodyClassName="p-0">
        {users.length === 0 ? (
          <EmptyState icon={UserCog} title="No users match" text="Try another name, email or roll number, or clear the filters." />
        ) : (
          <Table
            head={[
              <input
                key="all"
                type="checkbox"
                aria-label="Select everyone on this page"
                className="h-4 w-4 accent-[#12392D]"
                checked={users.filter((u) => u.id !== user.id).every((u) => selected.includes(u.id)) && users.length > 0}
                onChange={(e) => {
                  const ids = users.filter((u) => u.id !== user.id).map((u) => u.id);
                  setSelected((s) => (e.target.checked ? [...new Set([...s, ...ids])] : s.filter((x) => !ids.includes(x))));
                }}
              />,
              "Name",
              "Role",
              "Department",
              "Last sign-in",
              "Status",
              "",
            ]}
            minWidth={900}
          >
            {users.map((u) => (
              <Tr key={u.id} className={clsx(!u.isActive && "opacity-60", selected.includes(u.id) && "bg-forest-mist/40")}>
                <Td first className="w-10">
                  {u.id !== user.id && (
                    <input
                      type="checkbox"
                      aria-label={`Select ${u.name}`}
                      className="h-4 w-4 accent-[#12392D]"
                      checked={selected.includes(u.id)}
                      onChange={(e) => setSelected((s) => (e.target.checked ? [...s, u.id] : s.filter((x) => x !== u.id)))}
                    />
                  )}
                </Td>
                <Td>
                  <div className="flex max-w-[240px] items-center 2xl:max-w-[340px] gap-3">
                    <Avatar name={u.name} size={34} />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{u.name}</p>
                      <p className="truncate text-[12.5px] text-ink-3" title={u.email}>
                        {u.studentProfile?.rollNumber ? `${u.studentProfile.rollNumber}, ` : ""}
                        {u.email}
                      </p>
                    </div>
                  </div>
                </Td>
                <Td>
                  <Badge tone={u.role === "STUDENT" ? "neutral" : "forest"}>{ROLE_LABEL[u.role]}</Badge>
                </Td>
                <Td className="text-ink-2">{u.department?.code || u.institute?.code || "University"}</Td>
                <Td className="whitespace-nowrap text-[13px] text-ink-2">{u.lastLoginAt ? fmtAgo(u.lastLoginAt) : "Never"}</Td>
                <Td>
                  <div className="flex flex-col items-start gap-1">
                    {u.isActive ? <Badge tone="ok">Active</Badge> : <Badge tone="risk">Deactivated</Badge>}
                    {u.mustChangePassword && <Badge tone="marigold">Password not changed</Badge>}
                  </div>
                </Td>
                <Td last>
                  {u.id !== user.id && (
                    <div className="flex justify-end gap-0.5 [&>button]:px-2">
                      <Button variant="ghost" size="sm" onClick={() => sendLink.mutate(u)} disabled={!u.isActive || sendLink.isPending} title="Send password link" aria-label={`Send ${u.name} a password link`}>
                        <KeyRound className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => (u.isActive && u.role === "SUPERVISOR" ? setDeactivating(u) : toggle.mutate({ id: u.id, isActive: !u.isActive }))}
                        title={u.isActive ? "Deactivate" : "Activate"}
                        aria-label={`${u.isActive ? "Deactivate" : "Activate"} ${u.name}`}
                      >
                        {u.isActive ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setDeleting(u)} title="Delete" aria-label={`Delete ${u.name}`} className="hover:!bg-risk-tint hover:!text-risk">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </Td>
              </Tr>
            ))}
          </Table>
        )}
      </Panel>

      {pagination.totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm text-ink-2">
          <span>
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <Button variant="outline" size="sm" disabled={page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)}>
              Next
            </Button>
          </div>
        </div>
      )}

      <CreateUser open={creating} onClose={() => setCreating(false)} roles={CREATABLE[user.role]} onCreated={setIssued} />
      <ExportUsers open={exporting} onClose={() => setExporting(false)} />
      <PasswordLinks issued={issued} onClose={() => setIssued(null)} />
      <ImportUsers open={importing} onClose={() => setImporting(false)} />
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => (deleting === "selected" ? removeMany.mutate() : removeOne.mutate(deleting))}
        loading={removeOne.isPending || removeMany.isPending}
        danger
        title={deleting === "selected" ? `Delete ${selected.length} account${selected.length === 1 ? "" : "s"}?` : `Delete ${deleting?.name}?`}
        text="This can't be undone. Accounts that already have activity (in a group, submitted work, gave marks) are kept, so their records stay intact; deactivate those instead."
        confirmLabel="Delete permanently"
      />
      <ConfirmDialog
        open={!!deactivating}
        onClose={() => setDeactivating(null)}
        onConfirm={() => toggle.mutate({ id: deactivating.id, isActive: false })}
        loading={toggle.isPending}
        title={`Deactivate ${deactivating?.name}?`}
        text="They can't sign in any more. If they supervise groups, those groups move to the Allocation page so you can give them a new supervisor."
        confirmLabel="Deactivate"
      />
      <ConfirmDialog
        open={!!bulkConfirm}
        onClose={() => setBulkConfirm(null)}
        onConfirm={() => sendMany.mutate(bulkConfirm === "waiting" ? { waiting: true } : { userIds: selected })}
        loading={sendMany.isPending}
        title={bulkConfirm === "waiting" ? "Send links to everyone who hasn't changed their password?" : `Make password links for ${selected.length} ${selected.length === 1 ? "person" : "people"}?`}
        text={bulkConfirm === "waiting" ? "Each of these active accounts gets a link for choosing a new password. The current password works until they use it. Links you sent them earlier stop working." : "Links you sent them earlier stop working. Anyone who already has a password can keep using it."}
        confirmLabel="Make links"
      />
    </>
  );
}

// Empty form for a new user
const BLANK = { name: "", email: "", role: "STUDENT", departmentId: "", instituteId: "", rollNumber: "", program: "", semester: "", designation: "", researchAreas: [], maxGroups: "", githubUsername: "" };

// Popup for creating one user
function CreateUser({ open, onClose, roles, onCreated }) {
  const [f, setF] = useState(BLANK);
  // Makes a change handler for one field of the form
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e?.target ? e.target.value : e }));
  const institutes = useQuery({ queryKey: ["admin", "institutes"], queryFn: () => get("/admin/institutes"), enabled: open && f.role === "DEAN" });

  const create = useAction(
    () => {
      const body = { name: f.name.trim(), email: f.email.trim(), role: f.role };
      if (f.role === "DEAN") body.instituteId = f.instituteId;
      else if (f.role !== "RECTOR" && f.departmentId) body.departmentId = f.departmentId;
      if (f.githubUsername.trim()) body.githubUsername = f.githubUsername.trim();
      if (f.role === "STUDENT") body.studentProfile = { rollNumber: f.rollNumber.trim(), ...(f.program && { program: f.program }), ...(f.semester && { semester: Number(f.semester) }) };
      if (f.role === "SUPERVISOR") body.supervisorProfile = { ...(f.designation && { designation: f.designation }), researchAreas: f.researchAreas, ...(f.maxGroups && { maxGroups: Number(f.maxGroups) }) };
      return api.post("/admin/users", body);
    },
    {
      success: "Account created",
      invalidate: [["admin"]],
      onSuccess: (d) => {
        onCreated({ accounts: [{ name: d.user.name, email: d.user.email, password: d.password }] });
        setF(BLANK);
        onClose();
      },
    }
  );
  const ok = f.name.trim().length > 1 && f.email.includes("@") && (f.role !== "STUDENT" || f.rollNumber.trim().length >= 3) && (f.role !== "DEAN" || f.instituteId);

  return (
    <Modal
      open={open}
      onClose={onClose}
      width={580}
      title="Add a user"
      description="The portal makes a password for them. You see it on the next screen."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => create.mutate()} loading={create.isPending} disabled={!ok}>
            Create account
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <SelectField label="Role" name="newRole" value={f.role} onChange={set("role")}>
          {roles.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </SelectField>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label="Full name" name="newName" value={f.name} onChange={set("name")} />
          <Input label="Email" name="newEmail" type="email" value={f.email} onChange={set("email")} />
        </div>
        {f.role === "DEAN" ? (
          <SelectField label="Institute" name="inst" value={f.instituteId} onChange={set("instituteId")}>
            <option value="">Choose an institute</option>
            {(institutes.data?.institutes || []).map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </SelectField>
        ) : f.role !== "RECTOR" ? (
          <DepartmentSelect value={f.departmentId} onChange={set("departmentId")} />
        ) : null}
        {f.role === "STUDENT" && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input label="Roll number" name="roll" autoComplete="off"  value={f.rollNumber} onChange={set("rollNumber")} placeholder="SE-2022-010" />
            <Input label="Program" name="program" value={f.program} onChange={set("program")} placeholder="BS Software Engineering" />
            <Input label="Semester" name="semester" type="number" min={1} max={12} value={f.semester} onChange={set("semester")} />
          </div>
        )}
        {f.role === "SUPERVISOR" && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input label="Designation" name="desig" value={f.designation} onChange={set("designation")} placeholder="Assistant Professor" />
              <Input label="Max groups (optional)" name="maxg" type="number" min={1} max={30} value={f.maxGroups} onChange={set("maxGroups")} hint="Empty uses the department default" />
            </div>
            <ChipsInput label="Research areas" id="newAreas" values={f.researchAreas} onChange={set("researchAreas")} placeholder="Type and press Enter" />
          </>
        )}
        {["STUDENT", "SUPERVISOR"].includes(f.role) && <Input label="GitHub username (optional)" name="gh" value={f.githubUsername} onChange={set("githubUsername")} />}
      </div>
    </Modal>
  );
}
