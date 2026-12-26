"use client";

import { MessageSquareText } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChatPanel } from "@/components/assistant/ChatPanel";
import { isPrivatePath } from "@/config/site";

const TOGGLE = "ipm:assistant";

/** The chat icon. It takes no words, so it covers nothing. */
export function AssistantButton({ className }: { className: string }) {
  return (
    <button type="button" aria-label="Ask Ibhan" title="Ask Ibhan" aria-controls="assistant" onClick={() => window.dispatchEvent(new Event(TOGGLE))}
      className={`h-12 w-12 shrink-0 items-center justify-center rounded-full bg-pine text-white shadow-raised ring-2 ring-white hover:bg-ink ${className}`}>
      <MessageSquareText className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}

export function Assistant() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const toggle = () => { opener.current = document.activeElement as HTMLElement; setOpen((v) => !v); };
    window.addEventListener(TOGGLE, toggle);
    return () => window.removeEventListener(TOGGLE, toggle);
  }, []);
  if (isPrivatePath(pathname)) return null;
  const close = () => { setOpen(false); opener.current?.focus(); };
  return (
    <>
      <AssistantButton className="fixed bottom-6 right-2 z-30 hidden lg:inline-flex" />
      <ChatPanel open={open} close={close} />
    </>
  );
}
