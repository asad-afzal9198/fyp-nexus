"use client";

// Private notes that only the supervisor can see

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { Lock, Trash2 } from "lucide-react";
import { api, get } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import { fmtDate } from "@/lib/format";
import { useWorkspace } from "@/components/workspace/WorkspaceContext";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Loader";
import { ErrorState } from "@/components/ui/States";

export default function NotesPage() {
  const { groupId, role, archived } = useWorkspace();
  const q = useQuery({ queryKey: ["group", groupId, "notes"], queryFn: () => get(`/groups/${groupId}/notes`), enabled: role === "supervisor" });
  const [text, setText] = useState("");
  const add = useAction(() => api.post(`/groups/${groupId}/notes`, { content: text.trim() }), { success: "Note saved", invalidate: [["group", groupId, "notes"]], onSuccess: () => setText("") });
  const remove = useAction((id) => api.delete(`/groups/${groupId}/notes/${id}`), { success: "Note deleted", invalidate: [["group", groupId, "notes"]] });

  if (role !== "supervisor") return <ErrorState error={{ response: { data: { message: "Notes are private to the supervisor." } } }} />;
  if (q.isLoading) return <Skeleton className="h-72" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;

  return (
    <div className={archived ? "" : "grid grid-cols-1 gap-5 lg:grid-cols-[360px_minmax(0,1fr)]"}>
      {!archived && <Panel title="New note" className="self-start" action={<Lock className="h-4 w-4 text-ink-3" aria-hidden="true" />}>
        <p className="mb-3 text-[13px] text-ink-2">Only you can see these. Useful when writing evaluations.</p>
        <Textarea name="note" value={text} onChange={(e) => setText(e.target.value)} maxLength={5000} aria-label="Note" placeholder="e.g. Hamza is strong on hardware; push Ali on documentation." />
        <Button className="mt-3" onClick={() => add.mutate()} loading={add.isPending} disabled={!text.trim()}>
          Save note
        </Button>
      </Panel>}
      <ul className="space-y-3">
        <AnimatePresence initial={false}>
          {q.data.notes.map((n) => (
            <motion.li key={n.id} layout initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="group rounded-panel border border-line bg-[#FFFDF6] p-4">
              <p className="whitespace-pre-line text-[14.5px]">{n.content}</p>
              <div className="mt-2 flex items-center justify-between text-[12.5px] text-ink-3">
                {fmtDate(n.createdAt)}
                {!archived && <button onClick={() => remove.mutate(n.id)} className="grid h-7 w-7 place-items-center rounded-md opacity-0 hover:bg-risk-tint hover:text-risk focus:opacity-100 group-hover:opacity-100" aria-label="Delete note">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>}
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
        {q.data.notes.length === 0 && <li className="rounded-panel border border-dashed border-line-strong p-8 text-center text-sm text-ink-3">No notes yet.</li>}
      </ul>
    </div>
  );
}
