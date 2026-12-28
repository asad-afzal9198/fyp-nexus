"use client";

// Profile picture, or the initials when there is no picture

import clsx from "clsx";
import { useState } from "react";
import { initials } from "@/lib/format";
import { API_URL } from "@/lib/api";

// Uploaded pictures are stored by the backend as "/avatars/<file>"
const resolve = (src) => (src && src.startsWith("/avatars/") ? `${API_URL}${src}` : src);

// Stable colour per person, from a small calm palette
const TONES = ["bg-forest-mist text-forest", "bg-marigold-tint text-marigold-deep", "bg-ok-tint text-ok", "bg-[#E4E9F4] text-[#33528A]", "bg-[#F1E4EE] text-[#7C3F6E]"];
// Picks a colour from the name, so a person always gets the same one
function tone(name = "") {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length];
}

export function Avatar({ name, src, size = 36, className }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.38) };
  const [broken, setBroken] = useState(null);
  const url = resolve(src);
  if (url && broken !== url) {
    return <img src={url} alt={name} title={name} style={style} onError={() => setBroken(url)} className={clsx("shrink-0 rounded-full object-cover", className)} />;
  }
  return (
    <span
      style={style}
      className={clsx("inline-grid shrink-0 place-items-center rounded-full font-display font-semibold", tone(name), className)}
      aria-label={name}
      title={name}
    >
      {initials(name)}
    </span>
  );
}

// Several pictures in one row
export function AvatarStack({ people = [], size = 30, max = 4 }) {
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  return (
    <div className="flex -space-x-1">
      {shown.map((p) => (
        <Avatar key={p.id || p.name} name={p.name} src={p.avatarUrl} size={size} className="ring-2 ring-surface" />
      ))}
      {extra > 0 && (
        <span style={{ width: size, height: size }} className="grid place-items-center rounded-full bg-line text-xs font-medium text-ink-2 ring-2 ring-surface">
          +{extra}
        </span>
      )}
    </div>
  );
}
