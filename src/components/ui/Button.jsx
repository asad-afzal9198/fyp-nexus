// The button of the whole app. "variant" sets the look and "size" the height.

import clsx from "clsx";
import Link from "next/link";
import { Loader2 } from "lucide-react";

// Classes for each look
const VARIANTS = {
  primary: "bg-forest text-white hover:bg-forest-mid active:bg-forest-deep",
  accent: "bg-marigold text-ink hover:bg-[#EBB244] active:bg-marigold-deep",
  outline: "border border-line-strong bg-surface text-ink hover:border-forest/40 hover:bg-forest-mist/50",
  ghost: "text-ink-2 hover:bg-forest-mist/60 hover:text-ink",
  danger: "bg-risk text-white hover:bg-[#AD3A27]",
};
// Classes for each size
const SIZES = {
  sm: "h-8 px-3 text-[13px] gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
  lg: "h-12 px-5 text-[15px] gap-2",
};

// With "href" it becomes a link; with "loading" it shows a spinner and can't be clicked
export default function Button({ variant = "primary", size = "md", loading, href, className, children, disabled, ...props }) {
  const cls = clsx(
    "inline-flex select-none items-center justify-center rounded-tile font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60",
    VARIANTS[variant],
    SIZES[size],
    className
  );
  if (href) {
    return (
      <Link href={href} className={cls} {...props}>
        {children}
      </Link>
    );
  }
  return (
    <button className={cls} disabled={disabled || loading} {...props}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}
