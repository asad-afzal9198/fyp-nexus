"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { KeyRound } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAction } from "@/lib/useAction";
import Logo from "@/components/Logo";
import Button from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";

// Shown instead of the app while someone is signed in with a temporary password.
// The server refuses every other request until it's replaced.
export default function FirstPassword() {
  const { user, updateUser, logout } = useAuth();
  const [f, setF] = useState({ current: "", next: "", confirm: "" });
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const save = useAction(() => api.put("/auth/change-password", { currentPassword: f.current, newPassword: f.next }), {
    success: "Password saved. Welcome to the FYP Portal!",
    onSuccess: () => updateUser({ mustChangePassword: false }),
  });
  const mismatch = f.confirm && f.confirm !== f.next;
  const same = f.next && f.next === f.current;

  return (
    <main className="flex min-h-screen flex-col items-center px-4 py-8 sm:py-14">
      <Logo />
      <motion.section className="panel mt-8 w-full max-w-[440px] p-6 sm:p-8" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}>
        <span className="grid h-11 w-11 place-items-center rounded-full bg-marigold-tint text-marigold-deep">
          <KeyRound className="h-5 w-5" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-[24px] font-semibold leading-tight">Choose your own password</h1>
        <p className="mt-2 text-[14.5px] text-ink-2">You signed in with a temporary password. Replace it with one only you know, then you can start.</p>
        <form
          className="mt-6 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          {/* Lets password managers save the new password against the right account */}
          <input type="email" name="username" autoComplete="username" value={user.email} readOnly hidden />
          <Input label="Temporary password" name="current" type="password" autoComplete="current-password" value={f.current} onChange={set("current")} hint="The one you just signed in with" />
          <Input label="New password" name="next" type="password" autoComplete="new-password" value={f.next} onChange={set("next")} hint="At least 8 characters" error={same ? "Choose something different from the temporary password" : ""} />
          <Input label="Repeat new password" name="confirm" type="password" autoComplete="new-password" value={f.confirm} onChange={set("confirm")} error={mismatch ? "The passwords don't match" : ""} />
          <Button type="submit" size="lg" className="w-full" loading={save.isPending} disabled={!f.current || f.next.length < 8 || f.next !== f.confirm || !!same}>
            Save and continue
          </Button>
        </form>
      </motion.section>
      <p className="mt-5 text-center text-[13px] text-ink-3">
        Signed in as {user.email}.{" "}
        <button onClick={logout} className="font-medium text-forest hover:underline">
          Sign out
        </button>
      </p>
    </main>
  );
}
