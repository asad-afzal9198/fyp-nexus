"use client";

// My group: create a group, invite classmates, or leave the group

import { useState } from "react";
import clsx from "clsx";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { Crown, UserPlus, X, Github, LogOut, Users, Mail, Compass, Check } from "lucide-react";
import { api, get } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAction } from "@/lib/useAction";
import { useMyGroup } from "@/lib/useMyGroup";
import { STATUS_LABEL } from "@/lib/journey";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import { Input } from "@/components/ui/Field";
import { Avatar, AvatarStack } from "@/components/ui/Avatar";
import { ConfirmDialog } from "@/components/ui/Modal";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

// Members can change only in these two stages
const FORMING = ["FORMING", "SEEKING_SUPERVISOR"];
// Data to load again after every change on this page
const KEYS = [["student"], ["notifications"]];

// Shows the group, or the form for making one
export default function GroupPage() {
  const q = useMyGroup();
  if (q.isLoading) return <DashboardSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  return q.data.group ? <MyGroup data={q.data} /> : <NoGroup reason={q.data.reason} />;
}

// ---------------- Not in a group yet ----------------

// Form for creating a group; the creator becomes the leader
function NoGroup({ reason }) {
  const [name, setName] = useState("");
  const create = useAction((n) => api.post("/student/group", { name: n }), { success: "Group created. Now invite your teammates.", invalidate: KEYS });
  const noSession = reason && reason.toLowerCase().includes("session");

  return (
    <>
      <PageHeader title="My group" subtitle="Final year projects are done in groups. Start one, or join a group that invited you." />
      {noSession ? (
        <Panel>
          <EmptyState icon={Users} title="Group formation hasn't opened yet" text={reason} />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Panel title="Start a new group">
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                create.mutate(name);
              }}
            >
              <p className="text-sm text-ink-2">You'll be the group leader. Leaders invite members, send supervision requests and submit the proposal.</p>
              <Input label="Group name" name="groupName" placeholder="e.g. Team AgriTech" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
              <Button type="submit" loading={create.isPending} disabled={name.trim().length < 2}>
                Create group
              </Button>
            </form>
          </Panel>
          <Invitations />
        </div>
      )}
    </>
  );
}

// Invitations from other groups, with accept and decline
function Invitations() {
  const q = useQuery({ queryKey: ["student", "invites"], queryFn: () => get("/student/invites") });
  const respond = useAction(({ id, accept }) => api.post(`/student/invites/${id}/respond`, { accept }), { invalidate: KEYS });

  return (
    <Panel title="Invitations for you">
      {q.isLoading ? (
        <div className="h-24 animate-pulse rounded-tile bg-line/50" />
      ) : !q.data?.invites.length ? (
        <EmptyState icon={Mail} title="No invitations yet" text="When a group leader invites you by your roll number, it shows up here." />
      ) : (
        <ul className="space-y-3">
          {q.data.invites.map((inv) => (
            <li key={inv.id} className="rounded-tile border border-line p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{inv.group.name}</p>
                  <p className="text-[13px] text-ink-2">{inv.group.members.map((m) => m.user.name).join(", ")}</p>
                </div>
                <AvatarStack people={inv.group.members.map((m) => m.user)} size={28} />
              </div>
              <div className="mt-3 flex gap-2">
                <Button size="sm" onClick={() => respond.mutate({ id: inv.id, accept: true })} loading={respond.isPending && respond.variables?.id === inv.id && respond.variables.accept}>
                  <Check className="h-4 w-4" aria-hidden="true" /> Join group
                </Button>
                <Button size="sm" variant="ghost" onClick={() => respond.mutate({ id: inv.id, accept: false })}>
                  Decline
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ---------------- In a group ----------------

// Members, open invitations and GitHub link of the student's group
function MyGroup({ data }) {
  const { user } = useAuth();
  const { group, limits } = data;
  const me = group.members.find((m) => m.user.id === user.id);
  const isLeader = !!me?.isLeader;
  const forming = FORMING.includes(group.status);
  // Open invitations also take a place in the group
  const total = group.members.length + group.invites.length;
  const canInvite = isLeader && forming && total < limits.maxGroupSize;
  const ready = group.members.length >= limits.minGroupSize;

  const [invite, setInvite] = useState("");
  const [confirm, setConfirm] = useState(null); // { kind: "leave" } | { kind: "remove", member }

  // The box accepts a roll number or an email, so look for the @ sign
  const sendInvite = useAction(
    (v) => api.post("/student/group/invites", v.includes("@") ? { email: v.trim() } : { rollNumber: v.trim().toUpperCase() }),
    { success: "Invitation sent", invalidate: KEYS, onSuccess: () => setInvite("") }
  );
  const cancelInvite = useAction((id) => api.delete(`/student/group/invites/${id}`), { success: "Invitation cancelled", invalidate: KEYS });
  const remove = useAction((id) => api.delete(`/student/group/members/${id}`), { success: "Member removed", invalidate: KEYS, onSuccess: () => setConfirm(null) });
  const leave = useAction(() => api.post("/student/group/leave"), { invalidate: KEYS, onSuccess: () => setConfirm(null) });

  return (
    <>
      <PageHeader
        title={group.name}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            <Badge tone="forest">{STATUS_LABEL[group.status]}</Badge>
            <span>{group.session?.name} session</span>
          </span>
        }
        actions={group.supervisorId && <Button href={`/workspace/${group.id}`}>Open workspace</Button>}
      />

      {forming && ready && !group.supervisorId && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mb-5 flex flex-wrap items-center gap-3 rounded-panel border border-forest/20 bg-forest-mist/60 px-4 py-3.5 text-sm">
          <Compass className="h-5 w-5 text-forest" aria-hidden="true" />
          <span className="flex-1">Your group is complete enough to request a supervisor.</span>
          {isLeader ? (
            <Button href="/student/supervisors" size="sm">
              Find a supervisor
            </Button>
          ) : (
            <span className="text-ink-2">Your leader can send the request.</span>
          )}
        </motion.div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Panel
          title="Members"
          action={
            <span className="text-[13px] text-ink-2">
              {group.members.length} of {limits.maxGroupSize}
              {!ready && `, at least ${limits.minGroupSize} needed`}
            </span>
          }
        >
          {/* Slot meter */}
          <div className="mb-5 flex gap-1.5" aria-hidden="true">
            {Array.from({ length: limits.maxGroupSize }).map((_, i) => (
              <motion.span
                key={i}
                className={clsx("h-1.5 flex-1 rounded-full", i < group.members.length ? "bg-forest" : i < total ? "bg-marigold" : "bg-forest-mist")}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ delay: i * 0.06 }}
                style={{ originX: 0 }}
              />
            ))}
          </div>

          <ul className="divide-y divide-line/70">
            {group.members.map((m) => (
              <li key={m.user.id} className="flex items-center gap-3 py-3">
                <Avatar name={m.user.name} src={m.user.avatarUrl} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 font-medium">
                    {m.user.name}
                    {m.user.id === user.id && <span className="font-normal text-ink-3">(you)</span>}
                    {m.isLeader && <Crown className="h-3.5 w-3.5 text-marigold-deep" aria-label="Group leader" />}
                  </p>
                  <p className="truncate text-[13px] text-ink-2">
                    {m.user.studentProfile?.rollNumber}
                    {m.user.githubUsername && (
                      <span className="ml-2 inline-flex items-center gap-1 text-ink-3">
                        <Github className="h-3 w-3" aria-hidden="true" />
                        {m.user.githubUsername}
                      </span>
                    )}
                  </p>
                </div>
                {isLeader && forming && !m.isLeader && (
                  <Button variant="ghost" size="sm" onClick={() => setConfirm({ kind: "remove", member: m })} aria-label={`Remove ${m.user.name}`}>
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </li>
            ))}
            {group.invites.map((inv) => (
              <li key={inv.id} className="flex items-center gap-3 py-3 opacity-80">
                <span className="grid h-10 w-10 place-items-center rounded-full border-2 border-dashed border-marigold/60 text-marigold-deep">
                  <Mail className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{inv.invitedUser.name}</p>
                  <p className="text-[13px] text-ink-3">Invitation pending, {inv.invitedUser.studentProfile?.rollNumber}</p>
                </div>
                {isLeader && (
                  <Button variant="ghost" size="sm" onClick={() => cancelInvite.mutate(inv.id)}>
                    Cancel
                  </Button>
                )}
              </li>
            ))}
          </ul>

          {canInvite && (
            <form
              className="mt-4 flex items-end gap-2 border-t border-line pt-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (invite.trim()) sendInvite.mutate(invite);
              }}
            >
              <div className="flex-1">
                <Input label="Invite a classmate" name="invite" placeholder="Roll number (SE-2022-004) or email" value={invite} onChange={(e) => setInvite(e.target.value)} />
              </div>
              <Button type="submit" loading={sendInvite.isPending} disabled={!invite.trim()}>
                <UserPlus className="h-4 w-4" aria-hidden="true" /> Invite
              </Button>
            </form>
          )}
          {!isLeader && forming && <p className="mt-4 border-t border-line pt-4 text-[13px] text-ink-3">Only the group leader can invite or remove members.</p>}
        </Panel>

        <div className="space-y-5">
          <GithubCard group={group} />
          {forming && (
            <Panel title="Leave this group">
              <p className="mb-3 text-sm text-ink-2">
                {group.members.length === 1 ? "You're the only member, so leaving deletes the group." : isLeader ? "Leadership passes to the next member who joined." : "You can join or create another group afterwards."}
              </p>
              <Button variant="outline" size="sm" onClick={() => setConfirm({ kind: "leave" })}>
                <LogOut className="h-4 w-4" aria-hidden="true" /> Leave group
              </Button>
            </Panel>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirm?.kind === "leave"}
        onClose={() => setConfirm(null)}
        onConfirm={() => leave.mutate()}
        loading={leave.isPending}
        danger
        title="Leave this group?"
        text={`You'll be removed from ${group.name}. Pending supervision requests stay with the group.`}
        confirmLabel="Leave group"
      />
      <ConfirmDialog
        open={confirm?.kind === "remove"}
        onClose={() => setConfirm(null)}
        onConfirm={() => remove.mutate(confirm.member.user.id)}
        loading={remove.isPending}
        danger
        title={`Remove ${confirm?.member?.user.name}?`}
        text="They'll be notified and can join another group."
        confirmLabel="Remove member"
      />
    </>
  );
}

// Saves the link of the group's GitHub repository
function GithubCard({ group }) {
  const [url, setUrl] = useState(group.githubRepoUrl || "");
  const save = useAction((v) => api.put("/student/group/github", { githubRepoUrl: v || null }), { success: "Repository saved", invalidate: KEYS });
  return (
    <Panel title="GitHub repository" action={<Github className="h-4 w-4 text-ink-3" aria-hidden="true" />}>
      <p className="mb-3 text-sm text-ink-2">Link your repo so commits count toward each member's contribution. Add your GitHub username to your profile so commits match you.</p>
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(url.trim());
        }}
      >
        <div className="flex-1">
          <Input name="repo" placeholder="https://github.com/team/project" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Repository URL" />
        </div>
        <Button type="submit" variant="outline" loading={save.isPending}>
          Save
        </Button>
      </form>
    </Panel>
  );
}
