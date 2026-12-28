"use client";

// Announcements: the coordinator writes a notice and sees the earlier ones

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Megaphone, Trash2 } from "lucide-react";
import { api, get } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAction } from "@/lib/useAction";
import { fmtAgo } from "@/lib/format";
import { useSessionPicker } from "@/components/admin/SessionPicker";
import PageHeader from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/States";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import { Input, Textarea, SelectField } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Loader";

export default function AdminAnnouncements() {
  const { user } = useAuth();
  const sp = useSessionPicker();
  const list = useQuery({ queryKey: ["announcements"], queryFn: () => get("/announcements") });
  const defaultAudience = user.role === "DEPT_ADMIN" ? "department" : "session";
  const [f, setF] = useState({ title: "", content: "", audience: defaultAudience, sendEmail: false });
  // Sends the announcement
  const post = useAction(
    () =>
      api.post("/admin/announcements", {
        title: f.title.trim(),
        content: f.content.trim(),
        sendEmail: f.sendEmail,
        ...(f.audience === "session" && { sessionId: sp.sessionId }),
        ...(f.audience === "university" && { departmentId: null }),
      }),
    { success: (d) => `Posted to ${d.recipients} people`, invalidate: [["announcements"]], onSuccess: () => setF({ title: "", content: "", audience: defaultAudience, sendEmail: false }) }
  );
  const remove = useAction((id) => api.delete(`/admin/announcements/${id}`), { success: "Deleted", invalidate: [["announcements"]] });

  return (
    <>
      <PageHeader title="Announcements" subtitle="Everyone in the audience gets a notification" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[400px_minmax(0,1fr)]">
        <Panel title="New announcement" className="self-start">
          <div className="space-y-4">
            <Input label="Title" name="atitle" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={150} />
            <Textarea label="Message" name="acontent" value={f.content} onChange={(e) => setF({ ...f, content: e.target.value })} maxLength={5000} className="min-h-[140px]" />
            <SelectField label="Audience" name="aud" value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })}>
              {user.role === "DEPT_ADMIN" && <option value="department">Everyone in my department</option>}
              <option value="session">Students and supervisors in {sp.session?.name || "the selected session"}</option>
              {user.role === "SUPER_ADMIN" && <option value="university">Everyone in the university</option>}
            </SelectField>
            {f.audience === "session" && sp.picker}
            <label className="flex items-center gap-2.5 text-[14px]">
              <input type="checkbox" checked={f.sendEmail} onChange={(e) => setF({ ...f, sendEmail: e.target.checked })} className="h-4 w-4 accent-[#12392D]" />
              Also send by email
            </label>
            <Button onClick={() => post.mutate()} loading={post.isPending} disabled={!f.title.trim() || !f.content.trim()}>
              <Megaphone className="h-4 w-4" aria-hidden="true" /> Post announcement
            </Button>
          </div>
        </Panel>
        <section>
          <h2 className="mb-3 text-[17px] font-semibold">Posted</h2>
          {list.isLoading ? (
            <Skeleton className="h-48" />
          ) : !list.data?.announcements.length ? (
            <Panel>
              <EmptyState icon={Megaphone} title="Nothing posted yet" text="Announcements you post appear here with their audience." />
            </Panel>
          ) : (
            <ul className="space-y-3">
              {list.data.announcements.map((a) => (
                <li key={a.id} className="group panel p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{a.title}</p>
                      <p className="text-[12.5px] text-ink-3">
                        {fmtAgo(a.createdAt)}, {a.author.name}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      {a.session ? <Badge tone="forest">{a.session.name}</Badge> : a.department ? <Badge>{a.department.code}</Badge> : <Badge tone="marigold">University</Badge>}
                      {(a.department || user.role === "SUPER_ADMIN") && (
                        <button onClick={() => remove.mutate(a.id)} className="grid h-8 w-8 place-items-center rounded-md text-ink-3 hover:bg-risk-tint hover:text-risk focus:opacity-100 group-hover:opacity-100 lg:opacity-0" aria-label="Delete announcement">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="mt-2 line-clamp-3 whitespace-pre-line text-[14px] text-ink-2">{a.content}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
