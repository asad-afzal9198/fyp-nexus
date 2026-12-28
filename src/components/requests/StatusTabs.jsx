"use client";

// Buttons for showing waiting, approved or declined requests

import clsx from "clsx";

const STATUS_TABS = [
  ["PENDING", "Waiting"],
  ["APPROVED", "Approved"],
  ["REJECTED", "Declined"],
];

export default function StatusTabs({ value, onChange }) {
  return (
    <div className="mb-5 segmented" role="tablist">
      {STATUS_TABS.map(([k, l]) => (
        <button key={k} role="tab" aria-selected={value === k} onClick={() => onChange(k)} className={clsx("rounded-[8px] px-3.5 py-1.5", value === k ? "bg-forest text-white" : "text-ink-2 hover:text-ink")}>
          {l}
        </button>
      ))}
    </div>
  );
}
