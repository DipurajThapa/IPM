"use client";

import React, { useCallback, useEffect, useState } from "react";
import { StatePanel } from "@/components/ui/StatePanel";

export function TenantPortalClient() {
  const [loading, setLoading] = useState(true);
  const [tenancies, setTenancies] = useState<Record<string, unknown>[]>([]);
  const [charges, setCharges] = useState<Record<string, unknown>[]>([]);
  const [requests, setRequests] = useState<Record<string, unknown>[]>([]);

  const [category, setCategory] = useState("plumbing");
  const [priority, setPriority] = useState<"standard" | "urgent" | "emergency">("standard");
  const [description, setDescription] = useState("");
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [t, r] = await Promise.all([
        fetch("/api/v1/tenancies").then((res) => res.json()),
        fetch("/api/v1/requests").then((res) => res.json()),
      ]);
      setTenancies(t.tenancies ?? []);
      setCharges(t.charges ?? []);
      setRequests(r.requests ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/v1/tenancies").then((res) => res.json()),
      fetch("/api/v1/requests").then((res) => res.json()),
    ])
      .then(([t, r]) => {
        if (!active) return;
        setTenancies(t.tenancies ?? []);
        setCharges(t.charges ?? []);
        setRequests(r.requests ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function submitRequest(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const active = tenancies[0];
    if (!active) {
      setMsg({ type: "err", text: "No active tenancy linked to your account." });
      return;
    }

    const res = await fetch("/api/v1/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        propertyId: active.property_id,
        tenancyId: active.id,
        category,
        priority,
        description,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg({ type: "err", text: data?.error?.message ?? "Could not create request." });
      return;
    }
    setDescription("");
    setMsg({ type: "ok", text: `Service request logged (Ref: ${String(data.requestId).slice(0, 8)}).` });
    await loadData();
  }

  if (loading) {
    return <div className="mx-auto max-w-5xl px-4 py-12"><StatePanel state="loading" title="Loading Tenant Portal" /></div>;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Tenant Portal</h1>
        <p className="mt-1 text-sm text-slate-600">View your tenancy, rent ledger, and submit maintenance requests.</p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-bold text-slate-900">Your Tenancy &amp; Rent Charges</h2>
        {tenancies.length === 0 ? (
          <div className="mt-4"><StatePanel state="empty" title="No Active Tenancy Found" /></div>
        ) : (
          <div className="mt-4 space-y-4">
            {tenancies.map((t) => (
              <div key={String(t.id)} className="rounded-lg bg-[#EAE6DD] p-4 text-sm">
                <p className="font-semibold text-slate-900">{String(t.complex_name)} — {String(t.status).toUpperCase()}</p>
                <p className="text-slate-600">Monthly Rent: ₹{(Number(t.monthly_rent_paise) / 100).toLocaleString("en-IN")} · Term: {String(t.start_date).slice(0, 10)} to {String(t.end_date).slice(0, 10)}</p>
              </div>
            ))}
            {charges.length > 0 ? (
              <table className="w-full text-left text-sm">
                <thead><tr className="border-b text-slate-500"><th className="py-2">Period</th><th>Category</th><th>Amount (₹)</th><th>Status</th></tr></thead>
                <tbody>
                  {charges.map((c) => (
                    <tr key={String(c.id)} className="border-b border-slate-100">
                      <td className="py-2">{String(c.period_key)}</td>
                      <td>{String(c.category)}</td>
                      <td>{(Number(c.amount_paise) / 100).toLocaleString("en-IN")}</td>
                      <td className="font-medium">{String(c.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </div>
        )}
      </section>

      <section className="grid gap-8 md:grid-cols-2">
        <form onSubmit={submitRequest} className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Report Maintenance Issue</h2>
          {msg ? (
            <div className="mt-3"><StatePanel state={msg.type === "ok" ? "success" : "error"} title={msg.type === "ok" ? "Submitted" : "Error"} description={msg.text} /></div>
          ) : null}
          <div className="mt-4 space-y-3">
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="plumbing">Plumbing</option>
              <option value="electrical">Electrical</option>
              <option value="carpentry">Carpentry</option>
              <option value="appliance">Appliance</option>
            </select>
            <select value={priority} onChange={(e) => setPriority(e.target.value as "standard" | "urgent" | "emergency")} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="standard">Standard</option>
              <option value="urgent">Urgent</option>
              <option value="emergency">Emergency</option>
            </select>
            <textarea required rows={3} placeholder="Describe the issue..." value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <button type="submit" className="mt-4 min-h-[44px] w-full rounded-lg bg-[#D4943A] py-2.5 text-sm font-semibold text-[#1E211D] hover:bg-[#C0822D]">
            Send request
          </button>
        </form>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Your Service Requests</h2>
          {requests.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No requests submitted.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {requests.map((r) => (
                <li key={String(r.id)} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                  <div className="flex justify-between font-medium">
                    <span>{String(r.category)} ({String(r.priority)})</span>
                    <span>{String(r.status)}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{String(r.description)}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
