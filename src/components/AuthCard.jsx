"use client";

import { motion } from "framer-motion";
import Logo from "@/components/Logo";

// The centred card used by the pages people reach without signing in
export default function AuthCard({ icon: Icon, title, text, children, footer }) {
  return (
    <main className="flex min-h-screen flex-col items-center px-4 py-8 sm:py-14">
      <Logo />
      <motion.section className="panel mt-8 w-full max-w-[440px] p-6 sm:p-8" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}>
        <span className="grid h-11 w-11 place-items-center rounded-full bg-marigold-tint text-marigold-deep">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-[24px] font-semibold leading-tight">{title}</h1>
        {text && <p className="mt-2 text-[14.5px] text-ink-2">{text}</p>}
        {children}
      </motion.section>
      {footer && <p className="mt-5 text-center text-[13px] text-ink-3">{footer}</p>}
    </main>
  );
}
