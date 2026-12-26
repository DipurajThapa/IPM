"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Desk } from "@/lib/desk";
import type { DeskActionName } from "@/lib/desk-actions";
import type { FlatPart } from "@/lib/desk-todos";
import type { PrivateLink } from "@/components/desk/LinkToSend";
import { PageState } from "@/components/kit/ui";
import { call, useLoad } from "@/components/kit/api";

const REFRESH_MS = 60_000;

type Done<T> = string | ((result: T) => string);

interface Tools {
  desk: Desk;
  /** One desk step, then a fresh copy of everything. */
  act: <T = unknown>(action: DeskActionName, input: object, done?: Done<T>) => Promise<T>;
  /** Same, for steps with their own address. */
  post: <T = unknown>(url: string, body: object, done?: Done<T>) => Promise<T>;
  reload: () => Promise<void>;
  showOlder: () => void;
  notice: string;
  stale: string;
  /** A private link to pass on. It stays on screen until staff close it. */
  link: PrivateLink | null;
  giveLink: (link: PrivateLink | null) => void;
  flatId: string | null;
  openFlat: (id: string | null, part?: FlatPart) => void;
  /** Where on the flat's page to land, when a to-do asked for one place. */
  part: FlatPart | null;
  clearNotice: () => void;
}

const Context = createContext<Tools | null>(null);

export function useDesk(): Tools {
  const tools = useContext(Context);
  if (!tools) throw new Error("useDesk needs DeskProvider");
  return tools;
}

export function DeskProvider({ children, onOpenFlat }: { children: React.ReactNode; onOpenFlat: () => void }) {
  const [rows, setRows] = useState(200);
  const { data: desk, error, reload } = useLoad<Desk>(`/api/v1/admin/desk?rows=${rows}`);
  const showOlder = useCallback(() => setRows((n) => n + 200), []);
  const [notice, setNotice] = useState("");
  const [link, giveLink] = useState<PrivateLink | null>(null);
  const [flatId, setFlatId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) void reload(); }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [reload]);

  const post = useCallback(async <T,>(url: string, body: object, done: Done<T> = "Saved."): Promise<T> => {
    setNotice("");
    const result = await call<T>(url, body);
    await reload();
    setNotice(typeof done === "string" ? done : done(result));
    return result;
  }, [reload]);
  const act = useCallback(<T,>(action: DeskActionName, input: object, done?: Done<T>) => post<T>("/api/v1/admin/desk", { action, ...input }, done), [post]);
  const [part, setPart] = useState<FlatPart | null>(null);
  const openFlat = useCallback((id: string | null, to?: FlatPart) => { setFlatId(id); setPart(to ?? null); setNotice(""); window.scrollTo(0, 0); if (id) onOpenFlat(); }, [onOpenFlat]);
  const clearNotice = useCallback(() => setNotice(""), []);

  const tools = useMemo(() => (desk ? { desk, act, post, reload, showOlder, notice, stale: error, link, giveLink, flatId, openFlat, part, clearNotice } : null), [desk, act, post, reload, showOlder, notice, error, link, flatId, openFlat, part, clearNotice]);
  if (!tools) return <PageState error={error} retry={() => void reload()} />;
  return <Context.Provider value={tools}>{children}</Context.Provider>;
}
