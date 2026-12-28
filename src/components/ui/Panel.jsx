// White box with an optional title, used on almost every page

import clsx from "clsx";

export default function Panel({ title, action, children, className, bodyClassName, as: Tag = "section" }) {
  // Two padding classes on one element don't override each other reliably, so the
  // default is left out when the caller sets its own (e.g. "p-0" around a table)
  const ownPadding = /(^|\s)!?p-/.test(bodyClassName || "");
  const flush = /(^|\s)!?p-0\b/.test(bodyClassName || ""); // a table to the edges: keep the round corners
  return (
    <Tag className={clsx("panel min-w-0", flush && "overflow-hidden", className)}>
      {(title || action) && (
        <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-5 pt-4">
          {title && <h2 className="text-[17px] font-semibold">{title}</h2>}
          {action}
        </header>
      )}
      <div className={clsx(!ownPadding && (title ? "px-5 pb-5 pt-3" : "p-5"), bodyClassName)}>{children}</div>
    </Tag>
  );
}
