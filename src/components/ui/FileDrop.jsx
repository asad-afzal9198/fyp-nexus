"use client";

import clsx from "clsx";
import { useRef, useState } from "react";
import { FileUp, FileText, X } from "lucide-react";

// File types that can be chosen
const ACCEPT = ".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.rar,.png,.jpg,.jpeg,.txt,.md";

// Shows bytes as KB or MB
export const fileSize = (b) => (b == null ? "" : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

// Drag a file here or click to choose
export default function FileDrop({ file, onFile, maxMb = 20, accept = ACCEPT, hint }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState("");

  // Checks the size before the file is accepted
  const pick = (f) => {
    if (!f) return;
    if (f.size > maxMb * 1024 * 1024) return setError(`That file is ${fileSize(f.size)}. The limit is ${maxMb} MB.`);
    setError("");
    onFile(f);
  };

  if (file) {
    return (
      <div className="flex items-center gap-3 rounded-tile border border-forest/30 bg-forest-mist/40 px-4 py-3">
        <FileText className="h-5 w-5 text-forest" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-medium">{file.name}</p>
          <p className="text-[12.5px] text-ink-3">{fileSize(file.size)}</p>
        </div>
        <button type="button" onClick={() => onFile(null)} className="grid h-8 w-8 place-items-center rounded-md text-ink-3 hover:bg-surface hover:text-ink" aria-label="Remove file">
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          pick(e.dataTransfer.files?.[0]);
        }}
        className={clsx(
          "flex w-full flex-col items-center rounded-tile border-2 border-dashed px-4 py-7 text-center transition-colors",
          over ? "border-forest bg-forest-mist/50" : "border-line-strong hover:border-forest/50 hover:bg-paper"
        )}
      >
        <FileUp className={clsx("mb-2 h-6 w-6", over ? "text-forest" : "text-ink-3")} aria-hidden="true" />
        <span className="text-[14px] font-medium">Drop a file here or click to choose</span>
        <span className="mt-0.5 text-[12.5px] text-ink-3">{hint || `PDF, Word, PowerPoint, Excel, ZIP or images, up to ${maxMb} MB`}</span>
      </button>
      <input ref={input} type="file" accept={accept} className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      {error && <p className="mt-1.5 text-[13px] text-risk">{error}</p>}
    </div>
  );
}
