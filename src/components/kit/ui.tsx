"use client";

import React, { useId, useState } from "react";
import { FIELD_CLASS } from "@/components/forms/lead";
import { messageOf } from "@/components/kit/api";
import { BUTTON } from "@/components/kit/look";

const LABEL = "block text-sm font-semibold";
export function Notice({ kind, children }: { kind: "ok" | "err"; children: React.ReactNode }) {
  return (
    <p role={kind === "ok" ? "status" : "alert"} className={`rounded-md px-4 py-3 font-medium ${kind === "ok" ? "bg-leaf text-pine" : "bg-[#F8ECEB] text-[#92352C]"}`}>
      {children}
    </p>
  );
}

type InputProps = { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>;
export function Field({ label, hint, className = "", ...input }: InputProps) {
  const isFile = input.type === "file";
  return (
    <label className={`${LABEL} ${className}`}>
      {label}
      <input {...input} className={isFile ? "mt-2 block w-full text-sm font-normal" : FIELD_CLASS} />
      {hint ? <span className="mt-1 block text-sm font-normal text-muted">{hint}</span> : null}
    </label>
  );
}

type PickProps = { label: string; options: readonly (readonly [string | number, string])[] } & React.SelectHTMLAttributes<HTMLSelectElement>;
export function Pick({ label, options, className = "", ...select }: PickProps) {
  return (
    <label className={`${LABEL} ${className}`}>
      {label}
      <select {...select} className={FIELD_CLASS}>
        {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
    </label>
  );
}

export function Words({ label, className = "", ...area }: { label: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <label className={`${LABEL} ${className}`}>
      {label}
      <textarea rows={3} {...area} className={`${FIELD_CLASS} py-3`} />
    </label>
  );
}

interface FormProps {
  button: string; run: (data: FormData) => Promise<unknown>; children?: React.ReactNode; done?: string; look?: keyof typeof BUTTON;
}

/** A form that shows when it is working, what went wrong and when it is done. */
export function RunForm({ button, run, children, done, look = "main" }: FormProps) {
  const [state, setState] = useState<{ busy: boolean; error: string; ok: boolean }>({ busy: false, error: "", ok: false });
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setState({ busy: true, error: "", ok: false });
    try {
      await run(new FormData(form));
      form.reset();
      setState({ busy: false, error: "", ok: true });
    } catch (err) {
      setState({ busy: false, error: messageOf(err), ok: false });
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      {children}
      {state.error ? <Notice kind="err">{state.error}</Notice> : null}
      {state.ok && done ? <Notice kind="ok">{done}</Notice> : null}
      <button type="submit" disabled={state.busy} className={BUTTON[look]}>{state.busy ? "Working" : button}</button>
    </form>
  );
}

/** A form folded under its own name until someone needs it. */
export function Fold({ title, children, open }: { title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group mt-5 border-t border-line [details+&]:mt-0">
      <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-4 font-semibold text-pine underline-offset-4 hover:underline [&::-webkit-details-marker]:hidden">
        {title}
        <span aria-hidden="true" className="pr-1 text-2xl font-normal leading-none group-open:rotate-45">+</span>
      </summary>
      <div className="pb-6 pt-2">{children}</div>
    </details>
  );
}

/** One-press step. With `sure`, the first press asks and the second one acts. */
export function Act({ label, run, sure, look = "plain" }: { label: string; run: () => Promise<unknown>; sure?: string; look?: keyof typeof BUTTON }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const errorId = useId();
  async function go() {
    if (sure && !asking) return setAsking(true);
    setBusy(true);
    setError("");
    try {
      await run();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
      setAsking(false);
    }
  }
  return (
    <span className="inline-flex flex-col gap-2">
      {asking ? <span role="status" className="max-w-[44ch] text-sm">{sure}</span> : null}
      <span className="flex flex-wrap gap-2">
        <button type="button" onClick={go} disabled={busy} aria-describedby={error ? errorId : undefined} className={BUTTON[look]}>{asking ? `Yes, ${label.startsWith("I ") ? label : label.charAt(0).toLowerCase() + label.slice(1)}` : label}</button>
        {asking ? <button type="button" onClick={() => setAsking(false)} className={BUTTON.plain}>Go back</button> : null}
      </span>
      {error ? <span id={errorId} role="alert" className="max-w-[44ch] text-sm font-medium text-[#92352C]">{error}</span> : null}
    </span>
  );
}

export function Part({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} tabIndex={-1} className="mt-4 scroll-mt-4 rounded-2xl bg-white p-5 shadow-card first:mt-0">
      <h2 className="mb-4 text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

export function Facts({ rows }: { rows: (readonly [string, React.ReactNode])[] }) {
  return (
    <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
      {rows.map(([name, value]) => (
        <div key={name}><dt className="text-sm text-muted">{name}</dt><dd className="font-semibold">{value}</dd></div>
      ))}
    </dl>
  );
}

export function Tag({ children, strong }: { children: React.ReactNode; strong?: boolean }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-3 py-1 text-sm font-semibold ${strong ? "bg-[#FAF2EA] text-[#7A4B0E]" : "bg-leaf text-pine"}`}>{children}</span>;
}

/** Private photos, opened full size in a new tab. */
export function PhotoRow({ ids, of }: { ids: string[]; of: string }) {
  if (ids.length === 0) return null;
  return (
    <ul className="mt-3 flex flex-wrap gap-2">
      {ids.map((id, i) => (
        <li key={id}>
          <a href={`/api/v1/documents/${id}`} target="_blank" rel="noopener noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element -- private file from our own store */}
            <img src={`/api/v1/documents/${id}`} alt={`${of}, photo ${i + 1}`} width={112} height={84} loading="lazy" className="h-[84px] w-28 rounded-md object-cover" />
          </a>
        </li>
      ))}
    </ul>
  );
}

export function PageState({ error, retry }: { error: string; retry: () => void }) {
  return (
    <div className="mx-auto max-w-[1180px] px-4 py-16 sm:px-6">
      {error ? (
        <div className="max-w-xl space-y-4">
          <Notice kind="err">{error}</Notice>
          <button type="button" onClick={retry} className={BUTTON.plain}>Try again</button>
        </div>
      ) : <p role="status" className="text-lg text-muted">Loading</p>}
    </div>
  );
}
