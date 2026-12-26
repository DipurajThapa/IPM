"use client";

import { useState } from "react";
import { call, files, messageOf, readPaper } from "@/components/kit/api";
import { LINK } from "@/components/kit/look";
import { Act, Field, Notice, RunForm } from "@/components/kit/ui";
import { day } from "@/components/kit/words";
import type { FilesOf } from "@/lib/attachments";

const TYPES = "application/pdf,image/*";

export async function sendFiles(of: FilesOf, id: string, chosen: File[]): Promise<void> {
  for (const file of chosen) await call("/api/v1/attachments", { of, id, ...(await readPaper(file)) });
}

/** The optional file field for a form that sends its files along. */
export const FileField = ({ label }: { label: string }) => <Field label={label} name="files" type="file" accept={TYPES} multiple />;

/** Photos, receipts and PDFs kept with a repair, a tenancy or a report. Loaded when opened. */
export function Files({ of, id, title = "Photos and receipts", open }: { of: FilesOf; id: string; title?: string; open?: boolean }) {
  const [list, setList] = useState<{ id: string; name: string; created_at: string; mine: boolean }[] | null>(null);
  const [error, setError] = useState("");
  async function load() {
    try {
      setList((await call<{ files: NonNullable<typeof list> }>(`/api/v1/attachments?of=${of}&id=${id}`)).files);
      setError("");
    } catch (err) {
      setError(messageOf(err));
    }
  }
  const add = async (d: FormData) => { await sendFiles(of, id, files(d, "files")); await load(); };
  return (
    <details open={open} onToggle={(e) => { if (e.currentTarget.open && !list) void load(); }} className="group/files mt-3">
      <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-2 font-semibold text-pine underline-offset-4 hover:underline [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="text-xl font-normal leading-none group-open/files:rotate-45">+</span>
        {title}{list?.length ? ` (${list.length})` : ""}
      </summary>
      <div className="max-w-md space-y-3 pb-2 pt-1">
        {error ? <Notice kind="err">{error}</Notice> : null}
        {!list ? (error ? null : <p className="text-muted">Loading</p>) : list.length === 0 ? <p className="text-muted">Nothing added yet.</p> : (
          <ul className="space-y-1">{list.map((f) => <li key={f.id}><a href={`/api/v1/documents/${f.id}`} target="_blank" rel="noopener noreferrer" className={`break-all ${LINK}`}>{f.name}</a> <span className="text-muted">{day(f.created_at)}</span>{f.mine ? <> <Act label="Remove" sure="It will no longer show to anyone." run={async () => { await call("/api/v1/attachments", { removeId: f.id }); await load(); }} /></> : null}</li>)}</ul>
        )}
        <RunForm button="Add" look="plain" done="Added." run={add}><Field label="Photo or PDF" name="files" type="file" accept={TYPES} multiple required /></RunForm>
      </div>
    </details>
  );
}
