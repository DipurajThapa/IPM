"use client";

import React, { useEffect, useState } from "react";
import { StatePanel } from "@/components/ui/StatePanel";

interface MeResponse {
  accountId: string;
  email: string;
  fullName: string;
  grants: { role: string; scope_type: string; scope_id: string | null }[];
}

export default function AccountPage() {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function loadMe() {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/auth/me");
      if (res.ok) {
        setMe(await res.json());
      } else {
        setMe(null);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/v1/auth/me")
      .then(async (res) => {
        if (!active) return;
        setMe(res.ok ? await res.json() : null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const data = await res.json();
      setError(data?.error?.message ?? "Invalid credentials.");
      return;
    }
    await loadMe();
  }

  async function handleLogout() {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    setMe(null);
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <StatePanel state="loading" title="Checking Session" />
      </div>
    );
  }

  if (me) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-2xl font-bold text-slate-900">Welcome, {me.fullName}</h1>
          <p className="mt-1 text-sm text-slate-600">{me.email}</p>
          <div className="mt-6">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Active Role Grants
            </h2>
            <ul className="mt-2 space-y-2">
              {me.grants.map((g, idx) => (
                <li
                  key={idx}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800"
                >
                  <span className="font-semibold">{g.role}</span> — {g.scope_type}
                  {g.scope_id ? ` (${g.scope_id.slice(0, 8)}…)` : ""}
                </li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-6 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <form
        onSubmit={handleLogin}
        className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm"
      >
        <h1 className="text-2xl font-bold text-slate-900">Portal Sign In</h1>
        <p className="mt-1 text-sm text-slate-600">
          Access your Owner, Tenant, Vendor, or Operator portal.
        </p>

        {error ? (
          <div className="mt-4">
            <StatePanel state="error" title="Sign In Failed" description={error} />
          </div>
        ) : null}

        <div className="mt-5 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-sm font-medium text-slate-800">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#262924] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="login-password" className="block text-sm font-medium text-slate-800">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#262924] focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          className="mt-6 min-h-[44px] w-full rounded-lg bg-[#262924] px-4 py-2.5 text-sm font-semibold text-[#F5F3EE] hover:bg-[#373B34]"
        >
          Sign in
        </button>
      </form>
    </div>
  );
}
