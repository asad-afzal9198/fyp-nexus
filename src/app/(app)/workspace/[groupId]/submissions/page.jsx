"use client";

// Submissions: students upload files and the supervisor reviews them

import clsx from "clsx";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, FileText, Upload, Check, RotateCcw, Clock, AlertTriangle } from "lucide-react";
import { api, get, errorMessage } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import { downloadFile } from "@/lib/download";
import { fmtDate, fmtAgo } from "@/lib/format";
import { useWorkspace } from "@/components/workspace/WorkspaceContext";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Modal from "@/components/ui/Modal";
import FileDrop, { fileSize } from "@/components/ui/FileDrop";
import { SelectField, Textarea } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

// Colour and label for each review status
const STATUS = {
  SUBMITTED: { tone: "marigold", label: "Waiting for review", icon: Clock },
  ACCEPTED: { tone: "ok", label: "Accepted", icon: Check },
  REVISION_REQUESTED: { tone: "warn", label: "Revision requested", icon: RotateCcw },
};

export default function SubmissionsPage() {
  const { groupId, milestones, myAccess } = useWorkspace();
  const q = useQuery({ queryKey: ["group", groupId, "submissions"], queryFn: () => get(`/groups/${groupId}/submissions`) });
  const tasks = useQuery({ queryKey: ["group", groupId, "tasks"], queryFn: () => get(`/groups/${groupId}/tasks`), enabled: myAccess === "member" });
  const [reviewing, setReviewing] = useState(null);

  // Group submissions under their milestone (or task), newest version first
  const groups = useMemo(() => {
    const map = new Map();
    for (const s of q.data?.submissions || []) {
      const k = s.milestone ? `m:${s.milestone.id}` : `t:${s.task?.id}`;
      if (!map.has(k)) map.set(k, { title: s.milestone?.title || s.task?.title, kind: s.milestone ? "Milestone" : "Task", dueDate: s.milestone?.dueDate, items: [] });
      map.get(k).items.push(s);
    }
    return [...map.values()];
  }, [q.data]);

  if (q.isLoading) return <Skeleton className="h-96" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;

  return (
    <div className={clsx("grid gap-5", myAccess === "member" && "lg:grid-cols-[minmax(0,1fr)_340px]")}>
      <div className="min-w-0 space-y-4">
        {groups.length === 0 ? (
          <Panel>
            <EmptyState icon={FileText} title="No submissions yet" text={myAccess === "member" ? "Upload documents for each milestone, like your SRS or design document." : "Files the group uploads will appear here."} />
          </Panel>
        ) : (
          groups.map((g, gi) => (
            <motion.div key={g.title + gi} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: gi * 0.04 }}>
              <Panel title={g.title} action={<span className="text-[12.5px] text-ink-3">{g.kind}{g.dueDate && `, due ${fmtDate(g.dueDate)}`}</span>} bodyClassName="p-0 pt-3">
                <ul>
                  {g.items.map((s, i) => {
                    const st = STATUS[s.status];
                    return (
                      <li key={s.id} className={clsx("flex flex-wrap items-start gap-4 border-t border-line/70 px-5 py-4", i > 0 && "bg-paper/40")}>
                        <span className="num grid h-10 w-10 shrink-0 place-items-center rounded-tile border border-line-strong bg-surface text-[13px] font-semibold">v{s.version}</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate font-medium">{s.fileName}</p>
                            <Badge tone={st.tone}>{st.label}</Badge>
                            {s.isLate && (
                              <Badge tone="risk">
                                <AlertTriangle className="h-3 w-3" aria-hidden="true" /> Late
                              </Badge>
                            )}
                          </div>
                          <p className="mt-0.5 text-[13px] text-ink-3">
                            {s.submittedBy.name}, {fmtAgo(s.submittedAt)}
                            {s.fileSize ? `, ${fileSize(s.fileSize)}` : ""}
                          </p>
                          {s.feedback && <p className="mt-2 rounded-tile bg-paper px-3 py-2 text-[14px] text-ink-2">{s.feedback}</p>}
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => downloadFile(`/groups/${groupId}/submissions/${s.id}/file`, s.fileName).catch((e) => toast.error(errorMessage(e)))}
                          >
                            <Download className="h-4 w-4" aria-hidden="true" /> Download
                          </Button>
                          {myAccess === "supervisor" && i === 0 && (
                            <Button size="sm" onClick={() => setReviewing(s)}>
                              Review
                            </Button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Panel>
            </motion.div>
          ))
        )}
      </div>

      {myAccess === "member" && <UploadPanel groupId={groupId} milestones={milestones} tasks={tasks.data?.tasks || []} />}
      <ReviewModal submission={reviewing} groupId={groupId} onClose={() => setReviewing(null)} />
    </div>
  );
}

// Form for uploading a file for a milestone or a task
function UploadPanel({ groupId, milestones, tasks }) {
  const qc = useQueryClient();
  const [target, setTarget] = useState("");
  const [file, setFile] = useState(null);
  const [progress, setProgress] = useState(null);

  // Uploads the file and shows the progress
  async function upload() {
    const fd = new FormData();
    // The target looks like "m:12" (milestone) or "t:12" (task)
    const [kind, id] = target.split(":");
    fd.append(kind === "m" ? "milestoneId" : "taskId", id);
    fd.append("file", file);
    setProgress(0);
    try {
      await api.post(`/groups/${groupId}/submissions`, fd, { onUploadProgress: (e) => e.total && setProgress(Math.round((e.loaded / e.total) * 100)) });
      toast.success("Uploaded. Your supervisor has been notified.");
      setFile(null);
      qc.invalidateQueries({ queryKey: ["group", groupId] });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setProgress(null);
    }
  }

  return (
    <Panel title="Upload work" className="self-start lg:sticky lg:top-36">
      <div className="space-y-4">
        <SelectField label="What is this for?" name="target" value={target} onChange={(e) => setTarget(e.target.value)}>
          <option value="">Choose a milestone or task</option>
          <optgroup label="Milestones">
            {milestones.map((m) => (
              <option key={m.id} value={`m:${m.id}`}>
                {m.title}
              </option>
            ))}
          </optgroup>
          {tasks.length > 0 && (
            <optgroup label="Tasks">
              {tasks.map((t) => (
                <option key={t.id} value={`t:${t.id}`}>
                  {t.title}
                </option>
              ))}
            </optgroup>
          )}
        </SelectField>
        <FileDrop file={file} onFile={setFile} />
        {progress !== null && (
          <div className="h-1.5 overflow-hidden rounded-full bg-forest-mist" role="progressbar" aria-valuenow={progress}>
            <div className="h-full bg-forest transition-all" style={{ width: `${progress}%` }} />
          </div>
        )}
        <Button className="w-full" onClick={upload} disabled={!file || !target} loading={progress !== null}>
          <Upload className="h-4 w-4" aria-hidden="true" /> Upload
        </Button>
        <p className="text-[12.5px] text-ink-3">Uploading again for the same milestone creates a new version. Earlier versions are kept.</p>
      </div>
    </Panel>
  );
}

// Popup where the supervisor accepts a file or asks for changes
function ReviewModal({ submission, groupId, onClose }) {
  const [feedback, setFeedback] = useState("");
  const review = useAction((status) => api.patch(`/groups/${groupId}/submissions/${submission.id}/review`, { status, feedback: feedback.trim() || undefined }), {
    success: (_, status) => (status === "ACCEPTED" ? "Submission accepted" : "Revision requested"),
    invalidate: [["group", groupId], ["supervisor"]],
    onSuccess: () => {
      setFeedback("");
      onClose();
    },
  });
  return (
    <Modal
      open={!!submission}
      onClose={onClose}
      title="Review submission"
      description={submission && `${submission.fileName}, version ${submission.version}`}
      footer={
        <>
          <Button variant="outline" onClick={() => review.mutate("REVISION_REQUESTED")} loading={review.isPending && review.variables === "REVISION_REQUESTED"} disabled={!feedback.trim()}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> Request revision
          </Button>
          <Button onClick={() => review.mutate("ACCEPTED")} loading={review.isPending && review.variables === "ACCEPTED"}>
            <Check className="h-4 w-4" aria-hidden="true" /> Accept
          </Button>
        </>
      }
    >
      <Textarea label="Feedback" name="feedback" value={feedback} onChange={(e) => setFeedback(e.target.value)} maxLength={3000} placeholder="What's good, and what needs to change" hint="Required when requesting a revision. Students are notified by email." />
    </Modal>
  );
}
