"use client";

// Popup for downloading a list of users as an Excel file

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, ShieldCheck } from "lucide-react";
import { errorMessage, get } from "@/lib/api";
import { getDownload } from "@/lib/download";
import { useAuth } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/roles";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import { SelectField } from "@/components/ui/Field";

// "roles" are the account types this person manages. A coordinator exports only their own
// department; the super admin can also choose a department.
export default function ExportUsers({ roles, open, onClose }) {
  const { user } = useAuth();
  const isSuperAdmin = user.role === "SUPER_ADMIN";
  const [role, setRole] = useState(""); // empty means all users
  const [departmentId, setDepartmentId] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [busy, setBusy] = useState(false);
  const departments = useQuery({ queryKey: ["departments"], queryFn: () => get("/departments"), enabled: open && isSuperAdmin });
  const sessions = useQuery({ queryKey: ["admin", "sessions"], queryFn: () => get("/admin/sessions"), enabled: open });
  const sessionOptions = (sessions.data?.sessions || []).filter((s) => !departmentId || s.departmentId === departmentId);

  // Downloads the list with the chosen filters
  async function download() {
    setBusy(true);
    try {
      const params = { ...(role && { role }), ...(departmentId && { departmentId }), ...(sessionId && { sessionId }) };
      const name = await getDownload("/admin/users/export", params, "users.xlsx");
      toast.success(`${name} downloaded`);
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Export users to Excel"
      description="Name, email, role, department, roll number or designation, status, created date and last sign-in."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={download} loading={busy}>
            <Download className="h-4 w-4" aria-hidden="true" /> Download Excel
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <SelectField label="Who to include" name="exportRole" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">All users</option>
          {roles.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </SelectField>
        {isSuperAdmin && (
          <SelectField
            label="Department"
            name="exportDepartment"
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value);
              setSessionId("");
            }}
          >
            <option value="">All departments</option>
            {(departments.data?.departments || []).map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.code})
              </option>
            ))}
          </SelectField>
        )}
        <SelectField label="Session (optional)" name="exportSession" value={sessionId} onChange={(e) => setSessionId(e.target.value)} hint={sessionId ? "Only people in this session's groups are included. Students without a group are left out." : undefined}>
          <option value="">Any session</option>
          {sessionOptions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
              {s.department && !departmentId ? ` (${s.department.code})` : ""}
            </option>
          ))}
        </SelectField>
        <PasswordNote>Passwords are not in this file. If someone can&apos;t sign in, use the key button in the users list to make them a password link.</PasswordNote>
      </div>
    </Modal>
  );
}

// Note about passwords, also used in other popups
export function PasswordNote({ children }) {
  return (
    <p className="flex items-start gap-2.5 rounded-tile bg-forest-mist px-3.5 py-3 text-[13px] text-ink-2">
      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-forest" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}
