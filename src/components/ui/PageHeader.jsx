"use client";

// Title, subtitle and buttons at the top of a page

import { motion } from "framer-motion";

export default function PageHeader({ title, subtitle, actions, children }) {
  return (
    <motion.div
      className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
    >
      <div className="min-w-0">
        <h1 className="text-[28px] font-semibold leading-tight [text-wrap:balance] sm:text-[32px]">{title}</h1>
        {subtitle && <div className="mt-1.5 max-w-2xl text-ink-2">{subtitle}</div>}
        {children}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </motion.div>
  );
}
