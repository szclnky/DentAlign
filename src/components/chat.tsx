"use client";
import { RotateCcw, SendHorizontal } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { clearChat } from "@/app/actions";
import type { Reply } from "@/lib/ai/assistant";
import { formatDate, formatTime } from "@/lib/dates";
import { Confirm } from "./ui";

export type Message = { role: "user" | "assistant"; content: string } & Partial<Omit<Reply, "content">>;
const STARTERS = ["What services do you offer?", "What are your opening hours?", "I want a cleaning next Friday afternoon", "Can I cancel an approved visit?"];

export function Chat({ initial, signedIn }: { initial: Message[]; signedIn: boolean }) {
  const [messages, setMessages] = useState(initial);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; message: string } | null>(null);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [messages, busy, error]);

  async function send(text: string, again = false) {
    const message = text.trim();
    if (!message || busy) return;
    const earlier = messages.filter((m) => m.role === "user").slice(-3).map((m) => m.content);
    if (!again) setMessages((m) => [...m, { role: "user", content: message }]);
    setDraft(""); setError(null); setBusy(true);
    try {
      const res = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message, earlier: signedIn || again ? [] : earlier }), signal: AbortSignal.timeout(50_000) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError({ text: data.error ?? "The assistant couldn't answer. Try again.", message });
      else setMessages((m) => [...m, { role: "assistant", ...data }]);
    } catch {
      setError({ text: "Couldn't reach the assistant. Check your connection and try again.", message });
    } finally { setBusy(false); }
  }

  const chips = (list: string[]) => <div className="mt-3 flex flex-wrap gap-2">{list.map((s) => <button key={s} type="button" disabled={busy} onClick={() => send(s)} className="btn btn-quiet btn-small font-medium">{s}</button>)}</div>;
  return (
    <div className="panel flex h-[calc(100dvh-15rem)] min-h-[26rem] flex-col p-0">
      <div ref={log} role="log" aria-label="Conversation" tabIndex={0} className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
        {!messages.length && <div><p className="font-semibold">Ask about the clinic, or say when you&apos;d like to visit.</p>{chips(STARTERS)}</div>}
        {messages.map((m, i) => (
          <div key={i} className={`rise flex ${m.role === "user" ? "justify-end" : ""}`}>
            <div className={`max-w-[min(38rem,92%)] rounded-2xl px-4 py-3 ${m.role === "user" ? "rounded-br-sm bg-petrol text-white" : "rounded-bl-sm bg-mist"}`}>
              <span className="sr-only">{m.role === "user" ? "You: " : "Assistant: "}</span>
              <p className="whitespace-pre-line break-words">{m.content}</p>
              {!!m.slots?.length && <ul className="mt-3 grid gap-2">{m.slots.map((s) => (
                <li key={s.dentistId + s.date + s.time}><Link className="choice font-semibold" href={`/book?${new URLSearchParams({ service: s.serviceId, dentist: s.dentistId, date: s.date, time: s.time })}`}>{formatDate(s.date, "short")} at {formatTime(s.time)}<span className="block font-normal text-soft">{s.dentist}</span></Link></li>
              ))}</ul>}
              {!!m.sources?.length && <p className="mt-2 text-[0.9375rem] text-soft">Source: {m.sources.join(", ")}</p>}
              {m.notice && <p className="mt-2 border-t border-line pt-2 text-[0.9375rem] text-soft">{m.notice}</p>}
              {i === messages.length - 1 && !!m.suggestions?.length && chips(m.suggestions)}
            </div>
          </div>
        ))}
        {busy && <p role="status" className="flex items-center gap-2 text-soft"><span className="skeleton size-3 rounded-full" />Looking that up…</p>}
        {error && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg bg-gum-soft px-4 py-3 text-danger"><p>{error.text}</p><button type="button" className="btn btn-quiet btn-small" onClick={() => send(error.message, true)}><RotateCcw className="size-4" aria-hidden />Try again</button></div>}
      </div>
      <div className="flex items-end gap-2 border-t border-line p-3 sm:p-4">
      <form className="flex flex-1 items-end gap-2" onSubmit={(e) => { e.preventDefault(); send(draft); }}>
        <label htmlFor="chat-box" className="sr-only">Your message</label>
        <input id="chat-box" className="input" autoComplete="off" maxLength={1000} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Type your question" />
        <button type="submit" className="btn btn-primary" disabled={busy || !draft.trim()} aria-label="Send message"><SendHorizontal className="size-5" aria-hidden /></button>
      </form>
        {signedIn && messages.length > 0 && <Confirm label="Clear this conversation?" body="Your messages and the replies will be deleted." trigger="Clear" triggerClass="btn btn-quiet" submit="Clear conversation" values={{}} action={async () => { const r = await clearChat(); if (r.ok) { setMessages([]); setError(null); } return r; }} />}
      </div>
    </div>
  );
}
