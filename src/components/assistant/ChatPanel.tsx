"use client";

import { Mic, Square, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { AssistantAnswer } from "@/lib/assistant/answer";
import type { FlatCard } from "@/lib/assistant/flats";
import { ContactMe } from "@/components/assistant/ContactMe";
import { useVoice } from "@/components/assistant/voice";
import { call, messageOf } from "@/components/kit/api";
import { BUTTON, LINK } from "@/components/kit/look";
import { Notice } from "@/components/kit/ui";
import { day, rupees } from "@/components/kit/words";
import { BookedVisit } from "@/components/visits/BookedVisit";
import { SITE } from "@/config/site";

interface Turn { from: "user" | "assistant"; text: string; answer?: AssistantAnswer }
const STARTERS = ["Show me 2 BHK flats", "What papers will I need?", "Can you manage my flat?"];
const TURNS_SENT = 15;

function Flat({ f }: { f: FlatCard }) {
  return (
    <li className="flex gap-3 rounded-md border border-line bg-white p-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- served by our own document store */}
      {f.photoId ? <img src={`/api/v1/documents/${f.photoId}`} alt="" width={84} height={64} className="h-16 w-[84px] shrink-0 rounded object-cover" /> : null}
      <div>
        <p className="font-semibold">{f.title}</p>
        <p className="text-sm">{rupees(f.rentPaise)} a month, deposit {rupees(f.depositPaise)}. Free from {day(f.freeFrom)}.</p>
        <Link href={`/rentals/${f.slug}#book-visit`} className={`text-sm ${LINK}`}>See it and book a visit</Link>
      </div>
    </li>
  );
}

function Said({ turn }: { turn: Turn }) {
  if (turn.from === "user") return <li className="ml-10 w-fit max-w-full self-end whitespace-pre-line break-words rounded-lg bg-pine px-4 py-2.5 text-white">{turn.text}</li>;
  return (
    <li className="space-y-3">
      <p className="mr-6 w-fit max-w-full whitespace-pre-line break-words rounded-lg bg-leaf px-4 py-2.5">{turn.text}</p>
      {turn.answer?.flats.length ? <ul className="space-y-2">{turn.answer.flats.map((f) => <Flat key={f.slug} f={f} />)}</ul> : null}
      {turn.answer?.visit ? <BookedVisit visit={turn.answer.visit.visit} token={turn.answer.visit.manageToken} /> : null}
    </li>
  );
}

function useChat(answered: (reply: string) => void) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function ask(words: string) {
    const text = words.trim().slice(0, 1000);
    if (!text || busy) return;
    const next: Turn[] = [...turns, { from: "user", text }];
    setTurns(next);
    setBusy(true);
    setError("");
    try {
      const recent = next.slice(-TURNS_SENT);
      const messages = recent.slice(recent.findIndex((t) => t.from === "user")).map((t) => ({ role: t.from, text: t.text.slice(0, 1500) }));
      const answer = await call<AssistantAnswer>("/api/v1/assistant", { messages });
      setTurns([...next, { from: "assistant", text: answer.reply, answer }]);
      answered(answer.reply);
    } catch (err) {
      setTurns(turns);
      setError(messageOf(err));
      throw err;
    } finally {
      setBusy(false);
    }
  }
  const add = (text: string) => setTurns((t) => [...t, { from: "assistant", text }]);
  return { turns, busy, error, ask, add };
}

export function ChatPanel({ open, close }: { open: boolean; close: () => void }) {
  const [draft, setDraft] = useState("");
  const [person, setPerson] = useState(false);
  const spoken = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const voice = useVoice((words) => { spoken.current = true; void send(words); });
  const chat = useChat((reply) => { if (spoken.current) voice.speak(reply); });
  const last = chat.turns.at(-1);
  const showForm = person || Boolean(last?.answer?.passOn);

  async function send(words: string) {
    setDraft("");
    setPerson(false);
    // On failure the words go back in the box, so nothing has to be typed twice.
    await chat.ask(words).catch(() => setDraft(words));
  }
  useEffect(() => { if (open) input.current?.focus(); else voice.quiet(); }, [open, voice.quiet]); // eslint-disable-line react-hooks/exhaustive-deps -- only when it opens or closes
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [chat.turns.length, chat.busy, showForm]);

  return (
    <section id="assistant" role="dialog" aria-label="Ask Ibhan" hidden={!open} onKeyDown={(e) => { if (e.key === "Escape") close(); }}
      className={`fixed inset-x-0 bottom-0 top-14 z-50 flex-col rounded-t-lg border border-line bg-white shadow-2xl sm:inset-x-auto sm:bottom-6 sm:right-6 sm:top-auto sm:h-[min(640px,calc(100vh-48px))] sm:w-[420px] sm:rounded-lg ${open ? "flex" : "hidden"}`}>
      <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
        <div><h2 className="text-lg font-bold tracking-normal">Ask Ibhan</h2><p className="text-sm text-muted">Automatic answers from our listings, day and night</p></div>
        <button type="button" aria-label="Close" onClick={close} className="-mr-2 inline-flex h-11 w-11 items-center justify-center"><X className="h-5 w-5" /></button>
      </header>
      <div className="grow overflow-y-auto px-5 py-4">
        {chat.turns.length === 0 ? (
          <div>
            <p>Tell me the size, budget and area you want. I can also take a question for our team.</p>
            <div className="mt-4 flex flex-col items-start gap-2">{STARTERS.map((s) => <button key={s} type="button" onClick={() => void send(s)} className={BUTTON.plain}>{s}</button>)}</div>
          </div>
        ) : null}
        <ol aria-live="polite" className="flex flex-col gap-4">{chat.turns.map((t, i) => <Said key={i} turn={t} />)}</ol>
        {chat.busy ? <p role="status" className="mt-4 text-muted">Looking</p> : null}
        <div className="mt-4 space-y-3 empty:hidden">
          {chat.error || voice.problem ? <Notice kind="err">{chat.error || voice.problem}</Notice> : null}
          {showForm && !chat.busy ? <ContactMe question={chat.turns.filter((t) => t.from === "user").map((t) => t.text).slice(-3).join(" / ") || "Please call me"} needs={last?.answer?.needs ?? {}} done={() => { setPerson(false); chat.add(`Ibhan has your details and your question. We will call you during office hours, ${SITE.hours}.`); }} /> : null}
        </div>
        <div ref={end} />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); spoken.current = false; void send(draft); }} className="border-t border-line px-5 pb-4 pt-3">
        <div className="flex gap-2">
          <input ref={input} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1000} aria-label="Your question" placeholder={voice.listening ? "Listening" : "Your question"} className="min-h-[46px] min-w-0 grow rounded-md border border-[#A9B2A6] px-3 text-base" />
          {voice.canListen ? <button type="button" aria-label={voice.listening ? "Stop listening" : "Speak your question"} aria-pressed={voice.listening} disabled={chat.busy} onClick={voice.listen} className={`inline-flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-md border ${voice.listening ? "border-pine bg-pine text-white" : "border-ink/30"}`}>{voice.listening ? <Square className="h-4 w-4" /> : <Mic className="h-5 w-5" />}</button> : null}
          <button type="submit" disabled={chat.busy || !draft.trim()} className={BUTTON.main}>Send</button>
        </div>
        <p className="mt-2 text-sm text-muted">
          <button type="button" onClick={() => setPerson(true)} className={LINK}>Talk to a person</button>. {voice.canListen ? "The microphone uses your browser, which may send the sound to its maker. " : ""}<Link href="/privacy" className="underline">Privacy</Link>
        </p>
      </form>
    </section>
  );
}
