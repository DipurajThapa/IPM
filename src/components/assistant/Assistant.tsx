"use client";

import { MessageSquareText } from "lucide-react";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { ChatPanel } from "@/components/assistant/ChatPanel";
import { isPrivatePath } from "@/config/site";

export function Assistant() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  if (isPrivatePath(pathname)) return null;
  const close = () => { setOpen(false); opener.current?.focus(); };
  return (
    <>
      <button ref={opener} type="button" aria-expanded={open} aria-controls="assistant" onClick={() => setOpen((v) => !v)}
        className="fixed bottom-[84px] max-lg:[body:has(.contact-bar-two)_&]:bottom-[140px] right-3 z-30 inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-ink/30 bg-white px-4 font-semibold text-ink shadow-card hover:border-ink lg:bottom-6 lg:right-6 lg:px-5">
        <MessageSquareText className="h-5 w-5" aria-hidden="true" /> Ask Ibhan
      </button>
      <ChatPanel open={open} close={close} />
    </>
  );
}
