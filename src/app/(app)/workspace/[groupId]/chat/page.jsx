"use client";

// Team chat between the students and their supervisor

import clsx from "clsx";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { isSameDay, format, isToday, isYesterday } from "date-fns";
import { SendHorizontal, MessagesSquare, Wifi, WifiOff } from "lucide-react";
import { api, get, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useSocket } from "@/lib/socket";
import { useWorkspace } from "@/components/workspace/WorkspaceContext";
import Button from "@/components/ui/Button";
import { Avatar } from "@/components/ui/Avatar";
import { Skeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

// Heading between the messages of two days
const dayLabel = (d) => (isToday(d) ? "Today" : isYesterday(d) ? "Yesterday" : format(d, "EEEE, d MMMM"));

export default function ChatPage() {
  const { user } = useAuth();
  const { groupId, myAccess, archived } = useWorkspace();
  const socket = useSocket();
  const qc = useQueryClient();
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [live, setLive] = useState(false);
  const listRef = useRef(null);
  const stickToBottom = useRef(true);

  const q = useQuery({ queryKey: ["group", groupId, "messages"], queryFn: () => get(`/groups/${groupId}/messages`, { limit: 50 }), refetchOnMount: "always" });

  // Shows the messages when they are loaded
  useEffect(() => {
    if (q.data) {
      setMessages(q.data.messages);
      setHasMore(q.data.hasMore);
    }
  }, [q.data]);

  // Mark as read when opened (students)
  useEffect(() => {
    if (myAccess === "member") api.post(`/groups/${groupId}/messages/read`).catch(() => {});
  }, [groupId, myAccess, messages.length]);

  // Join the live room and receive new messages
  useEffect(() => {
    if (!socket) return;
    const join = () => socket.emit("group:join", groupId, (res) => setLive(!!res?.ok));
    const onMessage = (m) => {
      if (m.groupId !== groupId) return;
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
    };
    join();
    socket.on("connect", join);
    socket.on("disconnect", () => setLive(false));
    socket.on("message:new", onMessage);
    return () => {
      socket.emit("group:leave", groupId);
      socket.off("connect", join);
      socket.off("message:new", onMessage);
    };
  }, [socket, groupId]);

  // Keep the view pinned to the newest message unless the user scrolled up
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  // Loads 50 older messages and keeps the view where it was
  async function loadOlder() {
    const el = listRef.current;
    const before = el.scrollHeight;
    const { messages: older, hasMore: more } = await get(`/groups/${groupId}/messages`, { before: messages[0].createdAt, limit: 50 });
    stickToBottom.current = false;
    setMessages((prev) => [...older, ...prev]);
    setHasMore(more);
    requestAnimationFrame(() => (el.scrollTop = el.scrollHeight - before));
  }

  // Sends the typed message and adds it to the list
  async function send(e) {
    e?.preventDefault();
    const content = text.trim();
    if (!content || sending) return;
    setSending(true);
    try {
      const { data } = await api.post(`/groups/${groupId}/messages`, { content });
      stickToBottom.current = true;
      setMessages((prev) => (prev.some((x) => x.id === data.message.id) ? prev : [...prev, data.message]));
      setText("");
      qc.invalidateQueries({ queryKey: ["group", groupId, "activity"] });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSending(false);
    }
  }

  if (q.isLoading) return <Skeleton className="h-[520px]" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;

  return (
    <section className="panel flex h-[calc(100vh-290px)] min-h-[440px] flex-col overflow-hidden">
      <header className="flex items-center justify-between border-b border-line px-5 py-3">
        <h2 className="text-[16px] font-semibold">Team chat</h2>
        <span className={clsx("inline-flex items-center gap-1.5 text-[12.5px]", live ? "text-ok" : "text-ink-3")}>
          {live ? <Wifi className="h-3.5 w-3.5" aria-hidden="true" /> : <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />}
          {live ? "Live" : "Connecting"}
        </span>
      </header>

      <div
        ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="scrollbar-thin flex-1 overflow-y-auto px-4 py-4 sm:px-6"
        aria-live="polite"
      >
        {hasMore && (
          <div className="mb-4 text-center">
            <Button variant="ghost" size="sm" onClick={loadOlder}>
              Load earlier messages
            </Button>
          </div>
        )}
        {messages.length === 0 ? (
          <EmptyState icon={MessagesSquare} title="Start the conversation" text="Messages here are seen by your group and supervisor, and kept as a record of the project." />
        ) : (
          messages.map((m, i) => {
            const prev = messages[i - 1];
            const d = new Date(m.createdAt);
            const newDay = !prev || !isSameDay(new Date(prev.createdAt), d);
            const mine = m.sender.id === user.id;
            const grouped = prev && !newDay && prev.sender.id === m.sender.id && d - new Date(prev.createdAt) < 5 * 60 * 1000;
            const isSup = m.sender.role === "SUPERVISOR";
            return (
              <Fragment key={m.id}>
                {newDay && (
                  <div className="my-4 flex items-center gap-3 text-[12px] text-ink-3">
                    <span className="h-px flex-1 bg-line" />
                    {dayLabel(d)}
                    <span className="h-px flex-1 bg-line" />
                  </div>
                )}
                <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className={clsx("flex gap-2.5", mine && "flex-row-reverse", grouped ? "mt-1" : "mt-3")}>
                  <div className="w-8 shrink-0">{!grouped && !mine && <Avatar name={m.sender.name} src={m.sender.avatarUrl} size={32} />}</div>
                  <div className={clsx("max-w-[78%] sm:max-w-[65%]", mine && "text-right")}>
                    {!grouped && !mine && (
                      <p className="mb-1 text-[12.5px] text-ink-2">
                        {m.sender.name}
                        {isSup && <span className="ml-1.5 rounded-full bg-forest-mist px-1.5 py-px text-[11px] text-forest">Supervisor</span>}
                      </p>
                    )}
                    <div
                      className={clsx(
                        "inline-block whitespace-pre-wrap break-words rounded-[14px] px-3.5 py-2 text-left text-[14.5px] leading-relaxed",
                        mine ? "rounded-br-[4px] bg-forest text-white" : isSup ? "rounded-bl-[4px] border border-marigold/30 bg-marigold-tint/60" : "rounded-bl-[4px] border border-line bg-paper"
                      )}
                    >
                      {m.content}
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-3">{format(d, "h:mm a")}</p>
                  </div>
                </motion.div>
              </Fragment>
            );
          })
        )}
      </div>

      {!archived && <form onSubmit={send} className="flex items-end gap-2 border-t border-line bg-paper/50 p-3">
        <label htmlFor="chat-input" className="sr-only">
          Message
        </label>
        <textarea
          id="chat-input"
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          maxLength={4000}
          placeholder="Write a message"
          title="Enter to send, Shift+Enter for a new line"
          className="max-h-36 min-h-[44px] flex-1 resize-none rounded-tile border border-line-strong bg-surface px-3.5 py-2.5 text-[15px] focus:border-forest focus:outline-none focus:ring-4 focus:ring-forest/10"
        />
        <Button type="submit" className="h-11 w-11 !px-0" loading={sending} disabled={!text.trim()} aria-label="Send message">
          {!sending && <SendHorizontal className="h-5 w-5" />}
        </Button>
      </form>}
    </section>
  );
}
