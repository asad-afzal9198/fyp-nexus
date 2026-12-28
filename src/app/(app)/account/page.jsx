"use client";

// My account: shows the profile and lets the user change the password and picture

import { useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAction } from "@/lib/useAction";
import { ROLE_LABEL } from "@/lib/roles";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import AvatarUpload from "@/components/AvatarUpload";

export default function AccountPage() {
  const { user } = useAuth();
  const [f, setF] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  // Makes a change handler for one field of the form
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  // Sends the old and the new password
  const change = useAction(() => api.put("/auth/change-password", { currentPassword: f.currentPassword, newPassword: f.newPassword }), {
    success: "Password changed",
    onSuccess: () => setF({ currentPassword: "", newPassword: "", confirm: "" }),
  });
  const mismatch = f.confirm && f.newPassword !== f.confirm;

  return (
    <>
      <PageHeader title="Account" />
      <div className="grid grid-cols-1 max-w-4xl gap-5 md:grid-cols-2">
        <Panel title="Profile">
          <AvatarUpload />
          <p className="mt-2 text-[12.5px] text-ink-3">Shown to students, supervisors and leadership across the portal. JPG, PNG or WebP; it's cropped to a square.</p>
          <div className="mt-5 flex items-center gap-4 border-t border-line pt-4">
            <div>
              <p className="text-[17px] font-semibold">{user.name}</p>
              <p className="text-sm text-ink-2">{user.email}</p>
              <p className="text-sm text-ink-3">
                {ROLE_LABEL[user.role]}
                {user.department ? `, ${user.department.name}` : ""}
              </p>
            </div>
          </div>
          {user.studentProfile && <p className="mt-4 text-sm text-ink-2">Roll number: {user.studentProfile.rollNumber}</p>}
          <p className="mt-4 text-[13px] text-ink-3">To correct your name or email, contact your FYP coordinator.</p>
        </Panel>
        <Panel title="Change password">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              change.mutate();
            }}
          >
            <Input label="Current password" name="currentPassword" type="password" autoComplete="current-password" value={f.currentPassword} onChange={set("currentPassword")} />
            <Input label="New password" name="newPassword" type="password" autoComplete="new-password" value={f.newPassword} onChange={set("newPassword")} hint="At least 8 characters" />
            <Input label="Repeat new password" name="confirm" type="password" autoComplete="new-password" value={f.confirm} onChange={set("confirm")} error={mismatch ? "The passwords don't match" : ""} />
            <Button type="submit" loading={change.isPending} disabled={!f.currentPassword || f.newPassword.length < 8 || f.newPassword !== f.confirm}>
              Change password
            </Button>
          </form>
        </Panel>
      </div>
    </>
  );
}
