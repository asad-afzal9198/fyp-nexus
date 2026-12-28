"use client";

// Set password: opened from the link that the coordinator sends

import Link from "next/link";
import { useEffect, useState } from "react";
import { KeyRound, Link2Off } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import AuthCard from "@/components/AuthCard";
import Button from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";

// Opened from a one-time link: /set-password#<secret>. The part after "#" never
// reaches a server until this page sends it, so it can't end up in logs.
export default function SetPasswordPage() {
  const { login } = useAuth();
  const [token, setToken] = useState("");
  const [person, setPerson] = useState(null); // { name, email, isNew }
  const [problem, setProblem] = useState("");
  const [f, setF] = useState({ next: "", confirm: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const mismatch = f.confirm && f.confirm !== f.next;

  useEffect(() => {
    let current = true;
    const read = () => {
      const t = window.location.hash.slice(1);
      setPerson(null);
      setProblem("");
      setToken(t);
      if (!t) return setProblem("This link is incomplete. Copy the whole link and open it again.");
      api
        .post("/auth/password-link", { token: t })
        .then((r) => current && setPerson(r.data))
        .catch((err) => current && setProblem(err.response?.status === 400 ? "This link is incomplete. Copy the whole link and open it again." : errorMessage(err)));
    };
    read();
    // Opening a second link in the same tab only changes the "#" part
    window.addEventListener("hashchange", read);
    return () => {
      current = false;
      window.removeEventListener("hashchange", read);
    };
  }, []);

  // Saves the new password and signs the person in
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.post("/auth/set-password", { token, password: f.next });
    } catch (err) {
      if (err.response?.status === 410) setProblem(errorMessage(err));
      else setError(errorMessage(err));
      setBusy(false);
      return;
    }
    try {
      await login(person.email, f.next);
    } catch {
      // The password is saved, only the automatic sign-in failed
      window.location.replace("/login");
    }
  }

  if (problem) {
    return (
      <AuthCard icon={Link2Off} title="This link doesn't work" text={problem} footer={<Link href="/login" className="font-medium text-forest hover:underline">Go to sign in</Link>}>
        <Link href="/forgot-password" className="mt-6 block">
          <Button size="lg" className="w-full" tabIndex={-1}>
            Get a new link
          </Button>
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      icon={KeyRound}
      title={person?.isNew ? "Welcome! Choose your password" : "Choose a new password"}
      text={person ? `${person.name}, this is the password for ${person.email}. Only you will know it.` : "Checking your link…"}
      footer={person && !person.isNew ? "Saving signs you out on your other devices." : null}
    >
      {person && (
        <form className="mt-6 space-y-4" onSubmit={save}>
          {/* Lets password managers save the password against the right account */}
          <input type="email" name="username" autoComplete="username" value={person.email} readOnly hidden />
          <Input label="New password" name="next" type="password" autoComplete="new-password" value={f.next} onChange={set("next")} hint="At least 8 characters" />
          <Input label="Repeat new password" name="confirm" type="password" autoComplete="new-password" value={f.confirm} onChange={set("confirm")} error={mismatch ? "The passwords don't match" : ""} />
          {error && (
            <p className="rounded-tile bg-risk-tint px-3.5 py-2.5 text-sm text-risk" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" className="w-full" loading={busy} disabled={f.next.length < 8 || f.next !== f.confirm}>
            Save and sign in
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
