"use client";

// Find a supervisor: search the list, filter it and send a request

import clsx from "clsx";
import { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Search, Sparkles, Send, Info, ScanSearch } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { api, get } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAction } from "@/lib/useAction";
import { useMyGroup } from "@/lib/useMyGroup";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Modal from "@/components/ui/Modal";
import { Textarea } from "@/components/ui/Field";
import { Avatar } from "@/components/ui/Avatar";
import { Skeleton } from "@/components/ui/Loader";
import { MatchDetails } from "@/components/proposal/OriginalityReport";
import { EmptyState, ErrorState } from "@/components/ui/States";

// Colour and label for each request status
const REQUEST_BADGE = {
  PENDING: { tone: "marigold", label: "Request pending" },
  ACCEPTED: { tone: "ok", label: "Your supervisor" },
  REJECTED: { tone: "risk", label: "Declined" },
  EXPIRED: { tone: "neutral", label: "Request expired" },
  CANCELLED: { tone: "neutral", label: "Request cancelled" },
};

export default function SupervisorDirectory() {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [area, setArea] = useState("");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [requestFor, setRequestFor] = useState(null);

  const myGroup = useMyGroup();
  const group = myGroup.data?.group;
  const isLeader = group?.members.find((m) => m.user.id === user.id)?.isLeader;
  // Only a leader whose group is big enough and has no supervisor can send a request
  const canRequest = group && isLeader && !group.supervisorId && group.members.length >= (myGroup.data?.limits?.minGroupSize || 1);

  // Only filters that are in use are sent to the API
  const params = { ...(search && { search }), ...(availableOnly && { availableOnly: "true" }) };
  const q = useQuery({ queryKey: ["student", "supervisors", params], queryFn: () => get("/student/supervisors", params), placeholderData: keepPreviousData });

  // AI recommendations (Phase 5): shown only when the AI service answers
  const rec = useQuery({ queryKey: ["student", "recommended"], queryFn: () => get("/student/supervisors/recommended"), enabled: !!group, retry: false });

  // All research areas in the list, each one once and in A to Z order
  const areas = useMemo(() => {
    const all = (q.data?.supervisors || []).flatMap((s) => s.supervisorProfile?.researchAreas || []);
    return [...new Set(all)].sort();
  }, [q.data]);
  // Keeps the supervisors of the chosen research area
  const list = (q.data?.supervisors || []).filter((s) => !area || s.supervisorProfile?.researchAreas?.includes(area));

  return (
    <>
      <PageHeader title="Find a supervisor" subtitle="Browse supervisors by research area and send your group's request to the best match." />

      {!myGroup.isLoading && <Guidance group={group} isLeader={isLeader} canRequest={canRequest} minSize={myGroup.data?.limits?.minGroupSize} />}

      {rec.data?.recommendations?.length > 0 && (
        <Panel className="mb-5" title="Suggested for your project" action={<Sparkles className="h-4 w-4 text-marigold-deep" aria-hidden="true" />}>
          <p className="-mt-1 mb-3 text-[13px] text-ink-3">
            AI compares your {rec.data.basedOn === "proposal" ? "proposal" : "project idea"} with each supervisor's research areas and the projects they guided before.
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {rec.data.recommendations.map((r) => {
              const pct = Math.round(r.score * 100);
              const full = r.slots?.available === 0;
              return (
                <div key={r.supervisorId} className={clsx("rounded-tile border border-line p-3.5", full && "opacity-60")}>
                  <div className="flex items-center gap-3">
                    <Avatar name={r.name} src={r.avatarUrl} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14.5px] font-medium">{r.name}</p>
                      {r.designation && <p className="truncate text-[12.5px] text-ink-3">{r.designation}</p>}
                    </div>
                    <span className={clsx("rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold", pct >= 70 ? "bg-ok-tint text-ok" : pct >= 45 ? "bg-marigold-tint text-marigold-deep" : "bg-paper text-ink-2")}>{pct}%</span>
                  </div>
                  {r.reasons?.length > 0 && (
                    <ul className="mt-2.5 space-y-1 text-[13px] text-ink-2">
                      {r.reasons.map((x) => (
                        <li key={x} className="flex gap-2">
                          <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-ink-3" aria-hidden="true" />
                          {x}
                        </li>
                      ))}
                    </ul>
                  )}
                  {r.slots && <p className="mt-2 text-[12.5px] text-ink-3">{full ? "No slots open" : `${r.slots.available} of ${r.slots.max} slots open`}</p>}
                </div>
              );
            })}
          </div>
        </Panel>
      )}

      {/* Filters */}
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Search supervisors by name</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name"
            className="h-11 w-full rounded-tile border border-line-strong bg-surface pl-10 pr-3 text-[15px] placeholder:text-ink-3 focus:border-forest focus:outline-none focus:ring-4 focus:ring-forest/10"
          />
        </label>
        <label className="inline-flex cursor-pointer select-none items-center gap-2.5 text-sm text-ink-2">
          <span className={clsx("relative h-6 w-11 rounded-full transition-colors", availableOnly ? "bg-forest" : "bg-line-strong")}>
            <motion.span className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow" animate={{ left: availableOnly ? 22 : 2 }} transition={{ type: "spring", stiffness: 500, damping: 30 }} />
          </span>
          <input type="checkbox" className="sr-only" checked={availableOnly} onChange={(e) => setAvailableOnly(e.target.checked)} />
          Only with open slots
        </label>
      </div>
      {areas.length > 0 && (
        <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Filter by research area">
          {["", ...areas].map((a) => (
            <button
              key={a || "all"}
              onClick={() => setArea(a)}
              aria-pressed={area === a}
              className={clsx("rounded-full border px-3 py-1 text-[13px] transition-colors", area === a ? "border-forest bg-forest text-white" : "border-line-strong bg-surface text-ink-2 hover:border-forest/50")}
            >
              {a || "All areas"}
            </button>
          ))}
        </div>
      )}

      {q.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-56" />
          ))}
        </div>
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={q.refetch} />
      ) : list.length === 0 ? (
        <Panel>
          <EmptyState icon={Search} title="No supervisors match" text="Try another name or research area, or turn off the open-slots filter." />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((s, i) => (
            <motion.div key={s.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.04 }}>
              <SupervisorCard s={s} canRequest={canRequest} onRequest={() => setRequestFor(s)} />
            </motion.div>
          ))}
        </div>
      )}

      <RequestModal supervisor={requestFor} onClose={() => setRequestFor(null)} />
    </>
  );
}

// Tells the student why a request can't be sent yet
function Guidance({ group, isLeader, canRequest, minSize }) {
  let text = null;
  if (!group) text = <>You need a group before requesting a supervisor. <Link className="font-medium text-forest underline" href="/student/group">Create or join one</Link>.</>;
  else if (group.supervisorId) text = "Your group already has a supervisor. This list is for reference.";
  else if (!isLeader) text = "Only your group leader can send supervision requests.";
  else if (!canRequest) text = `Your group needs at least ${minSize} members before requesting a supervisor.`;
  if (!text) return null;
  return (
    <div className="mb-5 flex items-start gap-2.5 panel px-4 py-3 text-sm text-ink-2">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}

// Card of one supervisor, with open slots and the request button
function SupervisorCard({ s, canRequest, onRequest }) {
  const { slots, myRequestStatus } = s;
  const full = slots.available === 0;
  const badge = REQUEST_BADGE[myRequestStatus];
  // The group can't ask this supervisor again in these cases
  const blocked = ["PENDING", "ACCEPTED", "REJECTED"].includes(myRequestStatus);

  return (
    <article className="flex h-full flex-col panel p-5">
      <div className="flex items-start gap-3">
        <Avatar name={s.name} src={s.avatarUrl} size={48} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[16px] font-semibold">{s.name}</h3>
          <p className="truncate text-[13px] text-ink-2">
            {s.supervisorProfile?.designation || "Supervisor"}
            {s.department?.code ? `, ${s.department.code}` : ""}
          </p>
        </div>
      </div>

      {s.supervisorProfile?.bio && <p className="mt-3 line-clamp-2 text-[13.5px] text-ink-2">{s.supervisorProfile.bio}</p>}

      <div className="mt-3 flex flex-wrap gap-1.5">
        {(s.supervisorProfile?.researchAreas || []).map((a) => (
          <Badge key={a}>{a}</Badge>
        ))}
      </div>

      <div className="mt-auto pt-5">
        <div className="mb-3 flex items-center gap-3">
          <div className="flex gap-1" aria-hidden="true">
            {Array.from({ length: slots.max }).map((_, i) => (
              <span key={i} className={clsx("h-2.5 w-2.5 rounded-full", i < slots.current ? "bg-forest" : "border border-forest/30 bg-surface")} />
            ))}
          </div>
          <span className={clsx("text-[13px]", full ? "font-medium text-warn" : "text-ink-2")}>{full ? "No open slots" : `${slots.available} of ${slots.max} slots open`}</span>
        </div>
        {badge ? (
          <Badge tone={badge.tone} dot>
            {badge.label}
          </Badge>
        ) : null}
        {!blocked && (
          <Button variant={canRequest && !full ? "primary" : "outline"} size="sm" className="mt-2 w-full" disabled={!canRequest || full} onClick={onRequest}>
            <Send className="h-4 w-4" aria-hidden="true" /> Request supervision
          </Button>
        )}
      </div>
    </article>
  );
}

// Popup for writing the project idea and sending the request
function RequestModal({ supervisor, onClose }) {
  const [idea, setIdea] = useState("");
  const [message, setMessage] = useState("");
  const [check, setCheck] = useState(null);
  const [checking, setChecking] = useState(false);
  // Compares the idea with past projects before it is sent
  async function checkIdea() {
    setChecking(true);
    try {
      const { data } = await api.post("/student/idea-check", { text: idea });
      setCheck(data);
    } catch (err) {
      toast.error(err.response?.status === 503 ? "The originality checker isn't running right now." : errorMessage(err));
    } finally {
      setChecking(false);
    }
  }
  // Sends the request to the supervisor
  const send = useAction(() => api.post("/student/requests", { supervisorId: supervisor.id, projectIdea: idea, message: message || undefined }), {
    success: `Request sent to ${supervisor?.name}`,
    invalidate: [["student"]],
    onSuccess: () => {
      setIdea("");
      setMessage("");
      onClose();
    },
  });

  return (
    <Modal
      open={!!supervisor}
      onClose={onClose}
      title={`Request ${supervisor?.name}`}
      description="Describe your project idea clearly. Supervisors decide based on how well it fits their research area."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => send.mutate()} loading={send.isPending} disabled={idea.trim().length < 20}>
            Send request
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Textarea
          label="Project idea"
          name="idea"
          value={idea}
          onChange={(e) => setIdea(e.target.value)}
          maxLength={3000}
          placeholder="What problem does your project solve, for whom, and how?"
          hint="At least 20 characters."
        />
        <div className="rounded-tile border border-line bg-paper p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13px] text-ink-2">Has this been done before? Check before you send.</p>
            <Button type="button" variant="outline" size="sm" onClick={checkIdea} loading={checking} disabled={idea.trim().length < 20}>
              <ScanSearch className="h-4 w-4" aria-hidden="true" /> Check my idea
            </Button>
          </div>
          {check && <IdeaResult r={check} />}
        </div>
        <Textarea label="Message (optional)" name="message" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1000} className="min-h-[80px]" placeholder="Why you'd like to work with this supervisor" />
        <p className="text-[13px] text-ink-3">Requests expire if not answered within a few days, and you can have up to three pending at once.</p>
      </div>
    </Modal>
  );
}

// Colour and text for each result of the idea check
const IDEA_VERDICT = {
  ORIGINAL: ["ok", "Looks original", "No close match among past projects or this batch."],
  SIMILAR: ["warn", "Similar work exists", "Make your idea clearly different from the project below."],
  LIKELY_DUPLICATE: ["risk", "Already done", "A very similar project exists. Consider changing the idea."],
};

// Shows the result of the idea check
function IdeaResult({ r }) {
  const [tone, label, text] = IDEA_VERDICT[r.verdict];
  return (
    <div className="mt-3 space-y-2 border-t border-line pt-3 text-[13.5px]">
      <p className="flex flex-wrap items-center gap-2">
        <Badge tone={tone} dot>
          {label}
        </Badge>
        <span className="text-ink-2">{text}</span>
      </p>
      {r.matches?.slice(0, 2).map((m) => (
        <p key={m.title} className="text-ink-2">
          Closest: <strong className="text-ink">{m.title}</strong> ({Math.round(m.similarity * 100)}% match{m.source === "current" ? ", this batch" : m.year ? `, ${m.year}` : ""})
        </p>
      ))}
      {r.matches?.[0]?.reason && r.matches[0].similarity >= 0.5 && <MatchDetails m={r.matches[0]} />}
      {r.suggestions?.[0] && (
        <p className="text-ink-2">
          Idea to stand out: <span className="text-ink">{r.suggestions[0].description}</span>
        </p>
      )}
    </div>
  );
}
