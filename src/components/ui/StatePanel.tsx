"use client";

import React from "react";
import { AlertCircle, CheckCircle2, Info, Loader2, Lock } from "lucide-react";

export type PanelState = "loading" | "empty" | "error" | "forbidden" | "blocked" | "success";

interface StatePanelProps {
  state: PanelState;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function StatePanel({ state, title, description, action }: StatePanelProps) {
  const styles: Record<PanelState, { border: string; bg: string; text: string; icon: React.ReactNode }> = {
    loading: {
      border: "border-[#DDD9D0]",
      bg: "bg-[#FFFFFF]",
      text: "text-[#1E211D]",
      icon: <Loader2 className="h-6 w-6 animate-spin text-[#5B7186]" aria-hidden="true" />,
    },
    empty: {
      border: "border-[#DDD9D0]",
      bg: "bg-[#FFFFFF]",
      text: "text-[#1E211D]",
      icon: (
        /* The Lit Window 4-square brand device per Website Design Kit p. 16 */
        <div className="grid grid-cols-2 gap-1" aria-hidden="true">
          <span className="h-2.5 w-2.5 rounded-[2px] bg-[#D4943A]" />
          <span className="h-2.5 w-2.5 rounded-[2px] bg-[#D4943A]" />
          <span className="h-2.5 w-2.5 rounded-[2px] bg-[#D4943A]" />
          <span className="h-2.5 w-2.5 rounded-[2px] bg-[#D4943A]" />
        </div>
      ),
    },
    error: {
      border: "border-[#B5453A]/40",
      bg: "bg-[#F8ECEB]",
      text: "text-[#92352C]",
      icon: <AlertCircle className="h-6 w-6 text-[#B5453A]" aria-hidden="true" />,
    },
    forbidden: {
      border: "border-[#C9822B]/40",
      bg: "bg-[#FAF2EA]",
      text: "text-[#7A4B0E]",
      icon: <Lock className="h-6 w-6 text-[#C9822B]" aria-hidden="true" />,
    },
    blocked: {
      border: "border-[#C9822B]/40",
      bg: "bg-[#FAF2EA]",
      text: "text-[#7A4B0E]",
      icon: <Info className="h-6 w-6 text-[#4E6E78]" aria-hidden="true" />,
    },
    success: {
      border: "border-[#3D7A5A]/40",
      bg: "bg-[#ECF2EE]",
      text: "text-[#2F6248]",
      icon: <CheckCircle2 className="h-6 w-6 text-[#3D7A5A]" aria-hidden="true" />,
    },
  };

  const current = styles[state];

  return (
    <div
      role={state === "error" ? "alert" : "status"}
      className={`rounded-xl border ${current.border} ${current.bg} p-6 text-center shadow-[0_1px_2px_rgba(38,41,36,0.05)]`}
    >
      <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#FFFFFF] border border-[#DDD9D0]">
        {current.icon}
      </div>
      <h3 className={`text-base font-semibold ${current.text}`}>{title}</h3>
      {description ? <p className="mt-1 text-sm text-[#5C635A]">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
