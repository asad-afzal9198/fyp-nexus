"use client";

// FYP assistant: the chat screen. The answer comes from "POST /chatbot" in mock/routes/account.js.

import clsx from "clsx";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bot, SendHorizontal, Trash2, BookOpen, Globe, Sparkles } from "lucide-react";
import { api, get, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import PageHeader from "@/components/ui/PageHeader";
import Button from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Loader";
import { ErrorState } from "@/components/ui/States";

// Starter questions for each role
const STARTERS = {
  STUDENT: ["What's my next deadline?", "What sections does the SRS need?", "Explain REST vs GraphQL", "Show my open tasks"],
  SUPERVISOR: ["Which of my groups need attention?", "How many groups can I supervise?", "What is the plagiarism policy?", "Suggest FYP ideas in healthcare AI"],
  DEFAULT: ["What are the FYP milestones?", "What is the plagiarism policy?", "How are final marks calculated?", "What is the group size limit?"],
};

export default function AssistantPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [thinking, setThinking] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);

  const q = useQuery({ queryKey: ["chatbot", "history"], queryFn: () => get("/chatbot/history"), refetchOnWindowFocus: false });
  // Shows the earlier messages when they are loaded
  useEffect(() => {
    if (q.data) setMessages(q.data.messages);
  }, [q.data]);

  useLayoutEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, thinking]);

  // Sends a question and adds the answer to the chat
  async function ask(question) {
    const content = (question ?? text).trim();
    // Stop if the box is empty or an answer is still on its way
    if (!content || thinking) return;
    setText("");
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: "user", content }]);
    setThinking(true);
    try {
      const { data } = await api.post("/chatbot", { message: content });
      setMessages((prev) => [...prev, { id: `a-${Date.now()}`, role: "assistant", content: data.answer, sources: data.sources }]);
      qc.invalidateQueries({ queryKey: ["chatbot", "history"], refetchType: "none" });
    } catch (err) {
      const msg = err.response?.status === 503 ? "The assistant isn't available right now. Please try again in a little while." : errorMessage(err);
      setMessages((prev) => [...prev, { id: `e-${Date.now()}`, role: "assistant", content: msg, error: true }]);
    } finally {
      setThinking(false);
      inputRef.current?.focus();
    }
  }

  // Deletes the chat history
  async function clear() {
    try {
      await api.delete("/chatbot/history");
      setMessages([]);
      qc.setQueryData(["chatbot", "history"], { messages: [] });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  const starters = STARTERS[user.role] || STARTERS.DEFAULT;

  return (
    <>
      <PageHeader
        title="FYP assistant"
        subtitle="Ask about FYP rules, deadlines, your own project, or anything else. Rule answers come from the department handbook and show their source."
        actions={
          messages.length > 0 && (
            <Button variant="outline" size="sm" onClick={clear}>
              <Trash2 className="h-4 w-4" aria-hidden="true" /> Clear chat
            </Button>
          )
        }
      />

      {q.isLoading ? (
        <Skeleton className="h-[520px]" />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={q.refetch} />
      ) : (
        <section className="panel flex h-[calc(100vh-250px)] min-h-[460px] flex-col overflow-hidden">
          <div ref={listRef} className="scrollbar-thin flex-1 overflow-y-auto px-4 py-5 sm:px-6" aria-live="polite">
            {messages.length === 0 ? (
              <Welcome starters={starters} onPick={ask} />
            ) : (
              <div className="space-y-4">
                {messages.map((m) => (
                  <Bubble key={m.id} m={m} />
                ))}
                {thinking && <Thinking />}
              </div>
            )}
          </div>

          {messages.length > 0 && !thinking && (
            <div className="flex gap-2 overflow-x-auto border-t border-line px-4 py-2.5 sm:px-6">
              {starters.map((s) => (
                <button key={s} onClick={() => ask(s)} className="shrink-0 rounded-full border border-line-strong bg-surface px-3 py-1 text-[13px] text-ink-2 hover:border-forest/50">
                  {s}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask();
            }}
            className="flex items-end gap-2 border-t border-line p-3 sm:p-4"
          >
            <label htmlFor="ask" className="sr-only">
              Your question
            </label>
            <textarea
              id="ask"
              ref={inputRef}
              rows={1}
              value={text}
              maxLength={2000}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  ask();
                }
              }}
              placeholder="Ask a question"
              title="Enter to send, Shift+Enter for a new line"
              className="max-h-32 min-h-[44px] flex-1 resize-none rounded-tile border border-line-strong bg-surface px-3.5 py-2.5 text-[15px] placeholder:text-ink-3 focus:border-forest focus:outline-none focus:ring-4 focus:ring-forest/10"
            />
            <Button type="submit" className="h-11" disabled={!text.trim()} loading={thinking} aria-label="Send">
              <SendHorizontal className="h-4 w-4" aria-hidden="true" />
            </Button>
          </form>
        </section>
      )}
    </>
  );
}

// First screen of the chat, with suggested questions
function Welcome({ starters, onPick }) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center py-8 text-center">
      <span className="mb-3 grid h-14 w-14 place-items-center rounded-full bg-marigold-tint text-marigold-deep">
        <Bot className="h-6 w-6" aria-hidden="true" />
      </span>
      <h2 className="text-lg font-semibold">How can I help?</h2>
      <p className="mt-1 text-sm text-ink-2">Ask about FYP rules and your project, or any other question: code, concepts, ideas. Rule answers show the handbook section they came from.</p>
      <div className="mt-5 grid grid-cols-1 w-full gap-2 sm:grid-cols-2">
        {starters.map((s) => (
          <button key={s} onClick={() => onPick(s)} className="rounded-tile border border-line bg-surface px-3.5 py-2.5 text-left text-[14px] text-ink-2 transition-colors hover:border-forest/50 hover:text-ink">
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}

// One message in the chat, from the user or the assistant
function Bubble({ m }) {
  const mine = m.role === "user";
  const sources = Array.isArray(m.sources) ? m.sources : [];
  return (
    <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className={clsx("flex gap-2.5", mine && "flex-row-reverse")}>
      {!mine && (
        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-marigold-tint text-marigold-deep">
          <Sparkles className="h-4 w-4" aria-hidden="true" />
        </span>
      )}
      <div
        className={clsx(
          "max-w-[80%] rounded-panel px-4 py-2.5 text-[14.5px] leading-relaxed",
          mine ? "bg-forest text-white" : m.error ? "border border-risk/30 bg-risk-tint text-ink" : "border border-line bg-paper text-ink"
        )}
      >
        <MessageText text={m.content} />
        {sources.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {sources.map((s) => /^https?:\/\//.test(s.url || "") ? (
              <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" title="Opens in a new tab" className="inline-flex items-center gap-1 rounded-md bg-forest-mist px-2 py-0.5 text-[12px] text-forest underline-offset-2 hover:underline">
                <Globe className="h-3 w-3" aria-hidden="true" />
                {s.source}
              </a>
            ) : (
              <span key={s.source} title={s.snippet || undefined} className="inline-flex items-center gap-1 rounded-md bg-forest-mist px-2 py-0.5 text-[12px] text-forest">
                <BookOpen className="h-3 w-3" aria-hidden="true" />
                {s.source}
              </span>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}

// Plain text with ```fenced``` code blocks shown as code
function MessageText({ text }) {
  const parts = String(text || "").split(/```(\w*)\n?([\s\S]*?)```/g);
  const out = [];
  for (let i = 0; i < parts.length; i += 3) {
    if (parts[i]?.trim()) out.push(<p key={i} className="whitespace-pre-wrap">{parts[i].trim()}</p>);
    if (parts[i + 2] !== undefined) {
      out.push(
        <pre key={`c${i}`} className="scrollbar-thin my-2 overflow-x-auto rounded-tile bg-forest-deep p-3 text-[13px] leading-relaxed text-white">
          {parts[i + 1] && <span className="mb-1 block text-[11px] uppercase tracking-wide text-white/50">{parts[i + 1]}</span>}
          <code>{parts[i + 2].replace(/\n$/, "")}</code>
        </pre>
      );
    }
  }
  return <div className="space-y-2">{out}</div>;
}

// Shown while the assistant is preparing an answer
function Thinking() {
  return (
    <div className="flex gap-2.5" role="status" aria-label="The assistant is writing">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-marigold-tint text-marigold-deep">
        <Sparkles className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="flex items-center gap-1.5 rounded-panel border border-line bg-paper px-4 py-3">
        {[0, 1, 2].map((i) => (
          <span key={i} className="h-2 w-2 rounded-full bg-ink-3" style={{ animation: `pulse 1s ${i * 0.15}s infinite ease-in-out` }} />
        ))}
      </div>
    </div>
  );
}
