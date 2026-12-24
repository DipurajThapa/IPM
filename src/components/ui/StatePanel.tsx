"use client";

import React from "react";
import { AlertCircle, CheckCircle2, Inbox, Loader2, Lock } from "lucide-react";

export type PanelState = "loading" | "empty" | "error" | "forbidden" | "blocked" | "success";

interface StatePanelProps {
  state: PanelState;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function StatePanel({ state, title, description, action }: StatePanelProps) {
  const styles: Record<PanelState, { border: string; bg: string; icon: React.ReactNode }> = {
    loading: {
      border: "border-slate-200",
      bg: "bg-slate-50",
      icon: <Loader2 className="h-6 w-6 animate-spin text-[#0b1f3a]" aria-hidden="true" />,
    },
    empty: {
      border: "border-slate-200",
      bg: "bg-slate-50",
      icon: <Inbox className="h-6 w-6 text-slate-500" aria-hidden="true" />,
    },
    error: {
      border: "border-red-200",
      bg: "bg-red-50",
      icon: <AlertCircle className="h-6 w-6 text-red-600" aria-hidden="true" />,
    },
    forbidden: {
      border: "border-amber-200",
      bg: "bg-amber-50",
      icon: <Lock className="h-6 w-6 text-amber-700" aria-hidden="true" />,
    },
    blocked: {
      border: "border-amber-200",
      bg: "bg-amber-50",
      icon: <AlertCircle className="h-6 w-6 text-amber-700" aria-hidden="true" />,
    },
    success: {
      border: "border-emerald-200",
      bg: "bg-emerald-50",
      icon: <CheckCircle2 className="h-6 w-6 text-emerald-700" aria-hidden="true" />,
    },
  };

  const current = styles[state];

  return (
    <div
      role={state === "error" ? "alert" : "status"}
      className={`rounded-xl border ${current.border} ${current.bg} p-6 text-center`}
    >
      <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-sm">
        {current.icon}
      </div>
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      {description ? <p className="mt-1 text-sm text-slate-600">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
