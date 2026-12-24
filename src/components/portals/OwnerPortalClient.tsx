"use client";

import React, { useEffect, useState } from "react";
import { StatePanel } from "@/components/ui/StatePanel";

export function OwnerPortalClient() {
  const [loading, setLoading] = useState(true);
  const [properties, setProperties] = useState<Record<string, unknown>[]>([]);
  const [statements, setStatements] = useState<Record<string, unknown>[]>([]);
  const [requests, setRequests] = useState<Record<string, unknown>[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const [p, s, r] = await Promise.all([
          fetch("/api/v1/properties").then((res) => res.json()),
          fetch("/api/v1/statements").then((res) => res.json()),
          fetch("/api/v1/requests").then((res) => res.json()),
        ]);
        setProperties(p.properties ?? []);
        setStatements(s.statements ?? []);
        setRequests(r.requests ?? []);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return <div className="mx-auto max-w-5xl px-4 py-12"><StatePanel state="loading" title="Loading Owner Portfolio" /></div>;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Owner Portal</h1>
        <p className="mt-1 text-sm text-slate-600">Scoped view of your verified properties, maintenance activity, and statements.</p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-bold text-slate-900">Your Properties</h2>
        {properties.length === 0 ? (
          <div className="mt-4"><StatePanel state="empty" title="No Verified Properties Assigned" /></div>
        ) : (
          <table className="mt-4 w-full text-left text-sm">
            <thead><tr className="border-b text-slate-500"><th className="py-2">Complex</th><th>BHK</th><th>Occupancy</th><th>Readiness</th></tr></thead>
            <tbody>
              {properties.map((p) => (
                <tr key={String(p.id)} className="border-b border-slate-100">
                  <td className="py-2 font-medium">{String(p.complex_name)} ({String(p.locality)})</td>
                  <td>{String(p.bhk)} BHK</td>
                  <td>{String(p.occupancy_status)}</td>
                  <td>{String(p.readiness_status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-bold text-slate-900">Monthly Statements</h2>
        {statements.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No statements issued yet.</p>
        ) : (
          <table className="mt-4 w-full text-left text-sm">
            <thead><tr className="border-b text-slate-500"><th className="py-2">Complex</th><th>Period</th><th>Gross Rent (₹)</th><th>Expenses (₹)</th><th>Fee (₹)</th><th>Net Payable (₹)</th></tr></thead>
            <tbody>
              {statements.map((s) => (
                <tr key={String(s.id)} className="border-b border-slate-100">
                  <td className="py-2 font-medium">{String(s.complex_name)}</td>
                  <td>{String(s.period_key)}</td>
                  <td>{(Number(s.gross_rent_collected_paise) / 100).toLocaleString("en-IN")}</td>
                  <td>{(Number(s.approved_expenses_paise) / 100).toLocaleString("en-IN")}</td>
                  <td>{(Number(s.management_fee_paise) / 100).toLocaleString("en-IN")}</td>
                  <td className="font-bold text-[#0b1f3a]">{(Number(s.net_payable_paise) / 100).toLocaleString("en-IN")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-bold text-slate-900">Property Service Requests</h2>
        {requests.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No service requests recorded.</p>
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {requests.map((r) => (
              <li key={String(r.id)} className="flex justify-between rounded-lg border border-slate-100 bg-slate-50 px-4 py-2.5">
                <span><strong>{String(r.category)}</strong> — {String(r.description)}</span>
                <span className="font-medium text-slate-700">{String(r.status)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
