"use client";

import { useState } from "react";
import { BUTTON } from "@/components/kit/look";
import { whatsappTo } from "@/components/kit/words";

export interface PrivateLink { token: string; phone?: string | null; email?: string | null; say: string; path?: "/accept-invite" | "/visit" }

/** A private link, shown once. The key sits after the # so no server ever logs it. */
export function LinkToSend({ token, phone, email, say, path = "/accept-invite" }: PrivateLink) {
  const [copied, setCopied] = useState(false);
  const url = `${window.location.origin}${path}#${token}`;
  return (
    <div className="max-w-2xl rounded-md bg-leaf p-5">
      <p className="font-semibold">Send this link now. It is shown only once.</p>
      <input readOnly value={url} aria-label="Private link" onFocus={(e) => e.target.select()} className="mt-3 min-h-[46px] w-full rounded-md border border-[#A9B2A6] bg-white px-3 text-sm" />
      <div className="mt-3 flex flex-wrap gap-2">
        {phone ? <a href={whatsappTo(phone, `${say} ${url}`)} target="_blank" rel="noopener noreferrer" className={BUTTON.main}>Open WhatsApp</a> : null}
        {email ? <a href={`mailto:${email}?subject=${encodeURIComponent("Your Ibhan link")}&body=${encodeURIComponent(`${say} ${url}`)}`} className={BUTTON.plain}>Open email</a> : null}
        <button type="button" className={BUTTON.plain} onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true), () => setCopied(false))}>{copied ? "Copied" : "Copy link"}</button>
      </div>
      {path === "/accept-invite" ? <p className="mt-3 text-sm text-muted">It works once, for seven days. Only send it to the person it is for.</p> : null}
    </div>
  );
}
