import clsx from "clsx";
import { MapPin } from "lucide-react";

// A room or location with a pin. Long names wrap inside their box and the pin keeps its size.
export default function Place({ children, className }) {
  return (
    <span className={clsx("inline-flex min-w-0 max-w-full items-start gap-1 text-ink-3", className)}>
      <MapPin className="mt-[0.25em] h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </span>
  );
}
