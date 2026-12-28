"use client";

// Forgot password: tells the user how to get a new password link

import Link from "next/link";
import { useState } from "react";
import { KeyRound, MailCheck, UserRound } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import AuthCard from "@/components/AuthCard";
import Button from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [answer, setAnswer] = useState(null); // { emailed, message }
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const back = (
    <Link href="/login" className="font-medium text-forest hover:underline">
      Back to sign in
    </Link>
  );

  // Sends the email and shows the answer of the API
  async function send(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { data } = await api.post("/auth/forgot-password", { email });
      setAnswer(data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (answer) {
    return <AuthCard icon={answer.emailed ? MailCheck : UserRound} title={answer.emailed ? "Check your email" : "Ask your coordinator"} text={answer.message} footer={back} />;
  }

  return (
    <AuthCard icon={KeyRound} title="Forgot your password?" text="Enter your university email to get a link for choosing a new one." footer={back}>
      <form className="mt-6 space-y-4" onSubmit={send} noValidate>
        <Input label="University email" name="email" type="email" autoComplete="username" placeholder="name@university.edu.pk" value={email} onChange={(e) => setEmail(e.target.value)} error={error} />
        <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!email.includes("@")}>
          Send me a link
        </Button>
      </form>
    </AuthCard>
  );
}
