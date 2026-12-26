"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PhoneCall, X } from "lucide-react";
import { OwnerRequestForm } from "@/components/forms/OwnerRequestForm";
import { BTN } from "@/components/kit/site";

export const OWNER_CTA = "Looking for a Property Manager?";
const OPEN = "ipm:owner-form";

/** The one owner button. It opens the pop-up; without script it goes to the form on the home page. */
export function OwnerCta({ className = BTN, icon = true }: { className?: string; icon?: boolean }) {
  function open(e: React.MouseEvent) {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    window.dispatchEvent(new Event(OPEN));
  }
  return (
    <Link href="/#manage-my-flat" onClick={open} aria-haspopup="dialog" className={className}>
      {icon ? <PhoneCall aria-hidden="true" className="shrink-0" /> : null}
      {OWNER_CTA}
    </Link>
  );
}

/** Mounted once. The native dialog keeps focus inside, closes on Escape and hands focus back. What was typed stays until it is sent. */
export function OwnerModal() {
  const dialog = useRef<HTMLDialogElement>(null);
  const sent = useRef(false);
  const [round, setRound] = useState(0);
  const [used, setUsed] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const open = () => {
      setUsed(true);
      if (!dialog.current?.open) dialog.current?.showModal();
    };
    window.addEventListener(OPEN, open);
    return () => window.removeEventListener(OPEN, open);
  }, []);
  useEffect(() => dialog.current?.close(), [pathname]);

  // A sent form starts afresh next time, with its own key, so a second request is not swallowed.
  function closed() {
    if (!sent.current) return;
    sent.current = false;
    setRound((r) => r + 1);
  }

  return (
    <dialog ref={dialog} onClose={closed} onClick={(e) => e.target === dialog.current && dialog.current?.close()} aria-labelledby="owner-modal-title"
      className="m-auto max-h-[92dvh] w-[min(640px,calc(100%-16px))] overflow-y-auto rounded-xl bg-white p-0 text-ink backdrop:bg-ink/70">
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-white px-6 py-3 sm:px-9">
        <h2 id="owner-modal-title" className="text-xl font-bold">{OWNER_CTA}</h2>
        <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className="-mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center">
          <X aria-hidden="true" className="h-6 w-6" />
        </button>
      </div>
      {used ? <OwnerRequestForm key={round} onSent={() => (sent.current = true)} /> : null}
    </dialog>
  );
}
