"use client";

import React, { useEffect, useState } from "react";
import { StatePanel } from "@/components/ui/StatePanel";

export function VendorPortalClient() {
  const [loading, setLoading] = useState(true);
  const [workOrders, setWorkOrders] = useState<Record<string, unknown>[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/v1/work-orders");
        if (res.ok) {
          const data = await res.json();
          setWorkOrders(data.workOrders ?? []);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return <div className="mx-auto max-w-5xl px-4 py-12"><StatePanel state="loading" title="Loading Assigned Work Orders" /></div>;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Vendor &amp; Technician Portal</h1>
        <p className="mt-1 text-sm text-slate-600">Scoped view of work orders assigned to your organisation or technician account.</p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-bold text-slate-900">Assigned Work Orders</h2>
        {workOrders.length === 0 ? (
          <div className="mt-4"><StatePanel state="empty" title="No Assigned Work Orders" /></div>
        ) : (
          <table className="mt-4 w-full text-left text-sm">
            <thead><tr className="border-b text-slate-500"><th className="py-2">Complex</th><th>Trade</th><th>Scope</th><th>Status</th></tr></thead>
            <tbody>
              {workOrders.map((w) => (
                <tr key={String(w.id)} className="border-b border-slate-100">
                  <td className="py-2 font-medium">{String(w.complex_name)}</td>
                  <td>{String(w.trade)}</td>
                  <td>{String(w.scope_summary)}</td>
                  <td className="font-semibold">{String(w.status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
