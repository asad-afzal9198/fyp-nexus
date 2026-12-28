"use client";

// Broadcast: a supervisor sends one message to all or some of their groups

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Megaphone } from "lucide-react";
import { api, get } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Field";

export default function BroadcastPage() {
  const groups = useQuery({ queryKey: ["supervisor", "dashboard"], queryFn: () => get("/supervisor/dashboard") });
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [picked, setPicked] = useState([]);
  const send = useAction(() => api.post("/supervisor/broadcast", { title: title.trim(), message: message.trim(), ...(picked.length && { groupIds: picked }) }), {
    onSuccess: () => {
      setTitle("");
      setMessage("");
      setPicked([]);
    },
  });
  const list = groups.data?.groups || [];

  return (
    <>
      <PageHeader title="Message your groups" subtitle="Students receive it as a notification right away" />
      <Panel className="max-w-2xl">
        <div className="space-y-4">
          <Input label="Title" name="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} placeholder="e.g. No meeting this Friday" />
          <Textarea label="Message" name="message" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} />
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-ink-2">Send to</legend>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setPicked([])} aria-pressed={!picked.length} className={`rounded-full border px-3 py-1 text-[13px] ${!picked.length ? "border-forest bg-forest text-white" : "border-line-strong text-ink-2"}`}>
                All my groups
              </button>
              {list.map((g) => {
                const on = picked.includes(g.id);
                return (
                  <button
                    key={g.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setPicked((p) => (on ? p.filter((x) => x !== g.id) : [...p, g.id]))}
                    className={`rounded-full border px-3 py-1 text-[13px] ${on ? "border-forest bg-forest-mist text-forest" : "border-line-strong text-ink-2 hover:border-forest/50"}`}
                  >
                    {g.name}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <Button onClick={() => send.mutate()} loading={send.isPending} disabled={!title.trim() || !message.trim()}>
            <Megaphone className="h-4 w-4" aria-hidden="true" /> Send message
          </Button>
        </div>
      </Panel>
    </>
  );
}
