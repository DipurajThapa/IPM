"use client";

import React, { useState } from "react";
import Link from "next/link";
import { StatePanel } from "@/components/ui/StatePanel";

export default function AcceptInvitePage() {
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<"idle" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");

  async function handleAccept(e: React.FormEvent) {
    e.preventDefault();
    setStatus("idle");
    const res = await fetch("/api/v1/auth/accept-invite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatus("error");
      setMsg(data?.error?.message ?? "Invalid or expired invitation token.");
      return;
    }
    setStatus("done");
    setMsg(`Account activated for role: ${data.role}. You may now sign in.`);
  }

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <form onSubmit={handleAccept} className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Accept Portal Invitation</h1>
        <p className="mt-1 text-sm text-slate-600">Enter your single-use invitation token and choose a password.</p>

        {status === "done" ? (
          <div className="mt-4">
            <StatePanel
              state="success"
              title="Account Activated"
              description={msg}
              action={<Link href="/account" className="inline-block rounded-lg bg-[#0b1f3a] px-4 py-2 text-sm font-semibold text-white">Sign In</Link>}
            />
          </div>
        ) : status === "error" ? (
          <div className="mt-4"><StatePanel state="error" title="Activation Failed" description={msg} /></div>
        ) : null}

        <div className="mt-5 space-y-4">
          <input required placeholder="Invitation Token" value={token} onChange={(e) => setToken(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm" />
          <input required type="password" minLength={8} placeholder="New Password (min 8 chars)" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm" />
        </div>
        <button type="submit" className="mt-6 w-full rounded-lg bg-[#0b1f3a] py-2.5 text-sm font-semibold text-white hover:bg-[#132f54]">
          Activate Account
        </button>
      </form>
    </div>
  );
}
