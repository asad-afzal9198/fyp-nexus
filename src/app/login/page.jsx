"use client";

// Login page: email and password form, with a demo account for each role

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { Eye, EyeOff, Sparkles } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/api";
import { ROLE_HOME } from "@/lib/roles";
import { offerToSavePassword } from "@/lib/savePassword";
import Button from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import Logo from "@/components/Logo";
import JourneyHero from "@/components/JourneyHero";

// Demo accounts shown as buttons under the form
const DEMO = [
  { role: "Student", email: "se-2022-001@student.university.edu.pk" },
  { role: "Supervisor", email: "usman.tariq@university.edu.pk" },
  { role: "Coordinator", email: "coordinator.se@university.edu.pk" },
  { role: "Rector", email: "rector@university.edu.pk" },
  { role: "Head of department", email: "hod.se@university.edu.pk" },
  { role: "Super admin", email: "admin@university.edu.pk", password: "Admin@123" },
];

// The form itself; useSearchParams needs it to be inside <Suspense>
function LoginForm() {
  const { login, status, user } = useAuth();
  const router = useRouter();
  // The page the user wanted before being sent to login
  const next = useSearchParams().get("next");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Already signed in: go straight to the right home
  useEffect(() => {
    if (status === "authenticated") router.replace(ROLE_HOME[user.role]);
  }, [status, user, router]);

  // Checks the form and signs in. The demo buttons send "creds"; the form uses the typed values.
  async function signIn(e, creds) {
    e?.preventDefault();
    const em = creds?.email ?? email;
    const pw = creds?.password ?? password;
    if (!em || !pw) {
      setError("Enter your email and password.");
      return;
    }
    setBusy(true);
    setError("");
    // A wrong password lands in catch, so the page shows a message and doesn't crash
    try {
      const signedIn = await login(em, pw, next);
      // Not for the demo buttons, only for people who typed their password
           // Asks the browser to save the password after every login
      offerToSavePassword(signedIn, pw);
    } catch (err) {
      setError(errorMessage(err, "Sign-in failed."));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={signIn} className="space-y-4" noValidate>
      <Input
        label="University email"
        name="email"
        type="email"
        autoComplete="username"
        placeholder="name@university.edu.pk"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <Input
        label="Password"
        name="password"
        type={show ? "text" : "password"}
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        right={
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="grid h-8 w-8 place-items-center rounded-md text-ink-3 hover:text-ink"
            aria-label={show ? "Hide password" : "Show password"}
          >
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        }
      />

      {error && (
        <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="rounded-tile bg-risk-tint px-3.5 py-2.5 text-sm text-risk" role="alert">
          {error}
        </motion.p>
      )}

      <Button type="submit" size="lg" className="w-full" loading={busy}>
        Sign in
      </Button>

      <p className="text-center text-[13px]">
        <Link href="/forgot-password" className="font-medium text-forest hover:underline">
          Forgot password?
        </Link>
      </p>

      {process.env.NEXT_PUBLIC_SHOW_DEMO !== "false" && (
        <div className="border-t border-line pt-5">
          <p className="mb-2.5 text-[13px] text-ink-2">Try a demo account</p>
          <div className="flex flex-wrap gap-2">
            {DEMO.map((d) => (
              <button
                key={d.role}
                type="button"
                disabled={busy}
                onClick={() => {
                  setEmail(d.email);
                  setPassword(d.password || "Demo@123");
                  signIn(null, { email: d.email, password: d.password || "Demo@123" });
                }}
                className="rounded-full border border-line-strong bg-surface px-3 py-1 text-[13px] text-ink-2 transition-colors hover:border-forest hover:text-forest disabled:opacity-50"
              >
                {d.role}
              </button>
            ))}
          </div>
        </div>
      )}
    </form>
  );
}

// The whole page: the form on the left, the green panel on large screens only
export default function LoginPage() {
  return (
    <main className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="flex flex-col px-6 py-8 sm:px-12 lg:px-16">
        <Logo />
        <div className="flex flex-1 items-center">
          <motion.div
            className="mx-auto w-full max-w-[380px] py-12"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-marigold-tint px-3 py-1 text-[12.5px] font-medium text-marigold-deep">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> AI-Powered FYP Management System
            </span>
            <h1 className="text-[34px] font-semibold leading-[1.1]">Sign in to your project</h1>
            <p className="mb-8 mt-3 text-ink-2">Supervision, deadlines, submissions and results for your final year project, in one place.</p>
            <Suspense>
              <LoginForm />
            </Suspense>
          </motion.div>
        </div>
        <p className="text-[12.5px] text-ink-3">Institute of Engineering and Technology</p>
      </div>

      <aside className="relative hidden overflow-hidden bg-forest lg:flex lg:flex-col lg:justify-center lg:px-14">
        {/* Soft contour lines, like a map */}
        <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.05]" aria-hidden="true">
          <defs>
            <pattern id="contours" width="120" height="120" patternUnits="userSpaceOnUse">
              <path d="M0 60 Q30 20 60 60 T120 60" fill="none" stroke="#fff" strokeWidth="1" />
              <path d="M0 100 Q30 60 60 100 T120 100" fill="none" stroke="#fff" strokeWidth="1" />
              <path d="M0 20 Q30 -20 60 20 T120 20" fill="none" stroke="#fff" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#contours)" />
        </svg>
        <div className="relative mx-auto w-full max-w-[460px]">
          <h2 className="mb-4 font-display text-[34px] font-semibold leading-[1.1] text-white">
            <span className="text-marigold">AI-Powered</span> FYP Management System
          </h2>
          <p className="mb-6 max-w-sm font-display text-[22px] leading-snug text-white/90">Every final year project follows the same route. Here, you always know where you are on it.</p>
          <JourneyHero />
        </div>
      </aside>
    </main>
  );
}
