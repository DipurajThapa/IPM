"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { StatePanel } from "@/components/ui/StatePanel";

type Tab = "overview" | "leads" | "properties" | "tenancies" | "service" | "rules";

export function AdminConsole() {
  const [tab, setTab] = useState<Tab>("overview");
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const [kpis, setKpis] = useState<Record<string, number>>({});
  const [outbox, setOutbox] = useState<Record<string, unknown>[]>([]);
  const [leads, setLeads] = useState<Record<string, unknown>[]>([]);
  const [properties, setProperties] = useState<Record<string, unknown>[]>([]);
  const [listings, setListings] = useState<Record<string, unknown>[]>([]);
  const [applications, setApplications] = useState<Record<string, unknown>[]>([]);
  const [tenancies, setTenancies] = useState<Record<string, unknown>[]>([]);
  const [requests, setRequests] = useState<Record<string, unknown>[]>([]);
  const [workOrders, setWorkOrders] = useState<Record<string, unknown>[]>([]);
  const [statements, setStatements] = useState<Record<string, unknown>[]>([]);
  const [rules, setRules] = useState<Record<string, unknown>[]>([]);
  const [preventiveTasks, setPreventiveTasks] = useState<Record<string, unknown>[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, ld, pr, ls, ap, tn, sr, wo, st, rl, pv] = await Promise.all([
        fetch("/api/v1/admin/overview").then((r) => r.json()),
        fetch("/api/v1/leads").then((r) => r.json()),
        fetch("/api/v1/properties").then((r) => r.json()),
        fetch("/api/v1/admin/listings").then((r) => r.json()),
        fetch("/api/v1/applications").then((r) => r.json()),
        fetch("/api/v1/tenancies").then((r) => r.json()),
        fetch("/api/v1/requests").then((r) => r.json()),
        fetch("/api/v1/work-orders").then((r) => r.json()),
        fetch("/api/v1/statements").then((r) => r.json()),
        fetch("/api/v1/admin/rules").then((r) => r.json()),
        fetch("/api/v1/preventive").then((r) => r.json()),
      ]);
      setKpis(ov.kpis ?? {});
      setOutbox(ov.outbox ?? []);
      setLeads(ld.leads ?? []);
      setProperties(pr.properties ?? []);
      setListings(ls.listings ?? []);
      setApplications(ap.applications ?? []);
      setTenancies(tn.tenancies ?? []);
      setRequests(sr.requests ?? []);
      setWorkOrders(wo.workOrders ?? []);
      setStatements(st.statements ?? []);
      setRules(rl.rules ?? []);
      setPreventiveTasks(pv.tasks ?? []);
    } catch {
      setBanner({ type: "err", msg: "Failed to load operator console data." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/v1/admin/overview").then((r) => r.json()),
      fetch("/api/v1/leads").then((r) => r.json()),
      fetch("/api/v1/properties").then((r) => r.json()),
      fetch("/api/v1/admin/listings").then((r) => r.json()),
      fetch("/api/v1/applications").then((r) => r.json()),
      fetch("/api/v1/tenancies").then((r) => r.json()),
      fetch("/api/v1/requests").then((r) => r.json()),
      fetch("/api/v1/work-orders").then((r) => r.json()),
      fetch("/api/v1/statements").then((r) => r.json()),
      fetch("/api/v1/admin/rules").then((r) => r.json()),
      fetch("/api/v1/preventive").then((r) => r.json()),
    ])
      .then(([ov, ld, pr, ls, ap, tn, sr, wo, st, rl, pv]) => {
        if (!active) return;
        setKpis(ov.kpis ?? {});
        setOutbox(ov.outbox ?? []);
        setLeads(ld.leads ?? []);
        setProperties(pr.properties ?? []);
        setListings(ls.listings ?? []);
        setApplications(ap.applications ?? []);
        setTenancies(tn.tenancies ?? []);
        setRequests(sr.requests ?? []);
        setWorkOrders(wo.workOrders ?? []);
        setStatements(st.statements ?? []);
        setRules(rl.rules ?? []);
        setPreventiveTasks(pv.tasks ?? []);
      })
      .catch(() => {
        if (active) setBanner({ type: "err", msg: "Failed to load operator console data." });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function postJson(url: string, body: unknown, okMsg: string) {
    setBanner(null);
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({ type: "err", msg: data?.error?.message ?? "Operation failed." });
      return;
    }
    setBanner({ type: "ok", msg: okMsg });
    await loadAll();
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">IPM Operator Console</h1>
          <p className="text-sm text-slate-600">Live portfolio operations, approvals, QA, and reconciliation.</p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" /> Refresh
        </button>
      </div>

      {banner ? (
        <div className="mt-4">
          <StatePanel state={banner.type === "ok" ? "success" : "error"} title={banner.type === "ok" ? "Updated" : "Action Blocked"} description={banner.msg} />
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {(
          [
            ["overview", "Overview & Outbox"],
            ["leads", `Leads (${leads.length})`],
            ["properties", `Properties & Listings (${properties.length})`],
            ["tenancies", `Applications & Tenancies (${tenancies.length})`],
            ["service", `Service Desk & Statements (${requests.length})`],
            ["rules", `Preventive & Rules (${preventiveTasks.length})`],
          ] as [Tab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`min-h-[44px] rounded-lg px-3.5 py-2 text-sm font-medium ${
              tab === key ? "bg-[#262924] text-[#F5F3EE]" : "bg-[#EAE6DD] text-[#1E211D] hover:bg-[#DDD9D0]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="mt-8"><StatePanel state="loading" title="Loading Operational Data" /></div>
      ) : null}

      {!loading && tab === "overview" ? (
        <div className="mt-6 space-y-8">
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {[
              ["Total Units", kpis.totalProperties ?? 0],
              ["Occupied", kpis.occupiedProperties ?? 0],
              ["Rent Ready", kpis.readyProperties ?? 0],
              ["Active Tenancies", kpis.activeTenancies ?? 0],
              ["Open Requests", kpis.openServiceRequests ?? 0],
              ["Receivables (₹)", ((kpis.outstandingReceivablesPaise ?? 0) / 100).toLocaleString("en-IN")],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">{label}</p>
                <p className="mt-1 text-2xl font-bold text-[#262924]">{val}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Integration Outbox Queue</h2>
              <button
                type="button"
                onClick={() => void postJson("/api/v1/admin/overview", {}, "Outbox batch processed.")}
                className="rounded-lg bg-[#262924] px-3.5 py-1.5 text-xs font-semibold text-white"
              >
                Process / Replay Outbox
              </button>
            </div>
            {outbox.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No outbox events recorded.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead><tr className="border-b text-slate-500"><th className="py-2">Event</th><th>Entity</th><th>Status</th><th>Attempts</th><th>Last Error</th></tr></thead>
                  <tbody>
                    {outbox.map((o) => (
                      <tr key={String(o.id)} className="border-b border-slate-100">
                        <td className="py-2 font-medium">{String(o.event_type)}</td>
                        <td>{String(o.entity_id).slice(0, 8)}…</td>
                        <td><span className="rounded bg-slate-100 px-2 py-0.5">{String(o.status)}</span></td>
                        <td>{String(o.attempts)}</td>
                        <td className="text-red-600">{o.last_error ? String(o.last_error) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {!loading && tab === "leads" ? (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Acquisition Leads</h2>
          {leads.length === 0 ? (
            <div className="mt-4"><StatePanel state="empty" title="No Leads Yet" /></div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead><tr className="border-b text-slate-500"><th className="py-2">Name</th><th>Intent</th><th>Status</th><th>CRM Sync</th><th>Actions</th></tr></thead>
                <tbody>
                  {leads.map((l) => (
                    <tr key={String(l.id)} className="border-b border-slate-100">
                      <td className="py-2 font-medium">{String(l.full_name)}</td>
                      <td>{String(l.intent)}</td>
                      <td>{String(l.status)}</td>
                      <td>{String(l.crm_sync_status)}</td>
                      <td className="flex gap-2 py-2">
                        {l.status === "submitted" ? (
                          <button
                            type="button"
                            onClick={() =>
                              void postJson(`/api/v1/leads/${String(l.id)}`, { action: "qualify", nextStatus: "qualified", expectedVersion: Number(l.version) }, "Lead qualified.")
                            }
                            className="rounded border border-slate-300 px-2 py-1 hover:bg-slate-50"
                          >
                            Qualify
                          </button>
                        ) : null}
                        {l.status !== "converted" ? (
                          <button
                            type="button"
                            onClick={() =>
                              void postJson(`/api/v1/leads/${String(l.id)}`, { action: "convert" }, "Lead converted to canonical person.")
                            }
                            className="rounded bg-[#262924] px-2 py-1 text-white"
                          >
                            Convert
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {!loading && tab === "properties" ? (
        <div className="mt-6 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-slate-900">Managed Properties</h2>
            {properties.length === 0 ? (
              <div className="mt-4"><StatePanel state="empty" title="No Properties Registered" /></div>
            ) : (
              <table className="mt-4 w-full text-left text-xs">
                <thead><tr className="border-b text-slate-500"><th className="py-2">Complex</th><th>Unit</th><th>BHK</th><th>Occupancy</th><th>Readiness</th></tr></thead>
                <tbody>
                  {properties.map((p) => (
                    <tr key={String(p.id)} className="border-b border-slate-100">
                      <td className="py-2 font-medium">{String(p.complex_name)} ({String(p.locality)})</td>
                      <td>{String(p.private_unit_ref ?? "—")}</td>
                      <td>{String(p.bhk)}</td>
                      <td>{String(p.occupancy_status)}</td>
                      <td>{String(p.readiness_status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-slate-900">Listings</h2>
            {listings.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No listings created.</p>
            ) : (
              <table className="mt-4 w-full text-left text-xs">
                <thead><tr className="border-b text-slate-500"><th className="py-2">Headline</th><th>Slug</th><th>State</th><th>Action</th></tr></thead>
                <tbody>
                  {listings.map((ls) => (
                    <tr key={String(ls.id)} className="border-b border-slate-100">
                      <td className="py-2 font-medium">{String(ls.headline)}</td>
                      <td>{String(ls.public_slug)}</td>
                      <td>{String(ls.publication_state)}</td>
                      <td>
                        {ls.publication_state === "draft" ? (
                          <button
                            type="button"
                            onClick={() => void postJson("/api/v1/admin/listings", { action: "publish", listingId: String(ls.id) }, "Listing published.")}
                            className="rounded bg-[#262924] px-2.5 py-1 text-white"
                          >
                            Publish
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : null}

      {!loading && tab === "tenancies" ? (
        <div className="mt-6 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-slate-900">Rental Applications</h2>
            {applications.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No applications submitted.</p>
            ) : (
              <table className="mt-4 w-full text-left text-xs">
                <thead><tr className="border-b text-slate-500"><th className="py-2">Applicant</th><th>Complex</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {applications.map((a) => (
                    <tr key={String(a.id)} className="border-b border-slate-100">
                      <td className="py-2 font-medium">{String(a.applicant_name)}</td>
                      <td>{String(a.complex_name)}</td>
                      <td>{String(a.status)}</td>
                      <td className="flex gap-2 py-2">
                        {a.status === "submitted" ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void postJson("/api/v1/applications", { action: "decide", applicationId: String(a.id), decision: "accept" }, "Application accepted & unit reserved.")}
                              className="rounded bg-emerald-700 px-2 py-1 text-white"
                            >
                              Accept &amp; Reserve
                            </button>
                            <button
                              type="button"
                              onClick={() => void postJson("/api/v1/applications", { action: "decide", applicationId: String(a.id), decision: "reject" }, "Application rejected.")}
                              className="rounded border border-red-300 px-2 py-1 text-red-700"
                            >
                              Reject
                            </button>
                          </>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-slate-900">Tenancies</h2>
            {tenancies.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No active tenancies.</p>
            ) : (
              <table className="mt-4 w-full text-left text-xs">
                <thead><tr className="border-b text-slate-500"><th className="py-2">Tenant</th><th>Complex</th><th>Rent (₹)</th><th>Status</th></tr></thead>
                <tbody>
                  {tenancies.map((t) => (
                    <tr key={String(t.id)} className="border-b border-slate-100">
                      <td className="py-2 font-medium">{String(t.tenant_name ?? "—")}</td>
                      <td>{String(t.complex_name)}</td>
                      <td>{(Number(t.monthly_rent_paise) / 100).toLocaleString("en-IN")}</td>
                      <td>{String(t.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : null}

      {!loading && tab === "service" ? (
        <div className="mt-6 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-slate-900">Service Requests &amp; Work Orders</h2>
            {requests.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No service requests logged.</p>
            ) : (
              <table className="mt-4 w-full text-left text-xs">
                <thead><tr className="border-b text-slate-500"><th className="py-2">Complex</th><th>Category</th><th>Priority</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {requests.map((r) => (
                    <tr key={String(r.id)} className="border-b border-slate-100">
                      <td className="py-2 font-medium">{String(r.complex_name)}</td>
                      <td>{String(r.category)}</td>
                      <td>{String(r.priority)}</td>
                      <td>{String(r.status)}</td>
                      <td>
                        {r.status !== "closed" ? (
                          <button
                            type="button"
                            onClick={() => void postJson("/api/v1/requests", { action: "close", requestId: String(r.id), resolutionNotes: "Verified complete" }, "Request closed.")}
                            className="rounded border border-slate-300 px-2 py-1 hover:bg-slate-50"
                          >
                            Close Request
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {workOrders.length > 0 ? (
              <div className="mt-6">
                <h3 className="text-sm font-semibold text-slate-800">Child Work Orders</h3>
                <table className="mt-2 w-full text-left text-xs">
                  <thead><tr className="border-b text-slate-500"><th className="py-2">Trade</th><th>Vendor</th><th>Status</th><th>QA</th></tr></thead>
                  <tbody>
                    {workOrders.map((w) => (
                      <tr key={String(w.id)} className="border-b border-slate-100">
                        <td className="py-2 font-medium">{String(w.trade)}</td>
                        <td>{String(w.vendor_name ?? "Unassigned")}</td>
                        <td>{String(w.status)}</td>
                        <td className="flex gap-2 py-2">
                          {w.status !== "completed" ? (
                            <>
                              <button
                                type="button"
                                onClick={() => void postJson("/api/v1/work-orders", { action: "qa", workOrderId: String(w.id), qaOutcome: "passed", notes: "QA passed" }, "Work order passed QA.")}
                                className="rounded bg-emerald-700 px-2 py-1 text-white"
                              >
                                Pass QA
                              </button>
                              <button
                                type="button"
                                onClick={() => void postJson("/api/v1/work-orders", { action: "qa", workOrderId: String(w.id), qaOutcome: "rework_required", notes: "Rework needed" }, "Sent back for rework.")}
                                className="rounded border border-amber-400 px-2 py-1 text-amber-800"
                              >
                                Rework
                              </button>
                            </>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-slate-900">Owner Statements</h2>
            {statements.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No owner statements generated.</p>
            ) : (
              <table className="mt-4 w-full text-left text-xs">
                <thead><tr className="border-b text-slate-500"><th className="py-2">Owner</th><th>Complex</th><th>Period</th><th>Net Payable (₹)</th><th>Status</th></tr></thead>
                <tbody>
                  {statements.map((s) => (
                    <tr key={String(s.id)} className="border-b border-slate-100">
                      <td className="py-2 font-medium">{String(s.owner_name ?? "Owner")}</td>
                      <td>{String(s.complex_name)}</td>
                      <td>{String(s.period_key)}</td>
                      <td className="font-semibold">{(Number(s.net_payable_paise) / 100).toLocaleString("en-IN")}</td>
                      <td>{String(s.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : null}

      {!loading && tab === "rules" ? (
        <div className="mt-6 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Preventive Maintenance Tasks</h2>
              <button
                type="button"
                onClick={() => void postJson("/api/v1/preventive", { action: "scan_overdue" }, "Overdue preventive scan completed.")}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Scan Overdue
              </button>
            </div>
            {preventiveTasks.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No preventive schedules recorded.</p>
            ) : (
              <table className="mt-4 w-full text-left text-xs">
                <thead><tr className="border-b text-slate-500"><th className="py-2">Complex</th><th>Task</th><th>Period</th><th>Due</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {preventiveTasks.map((pt) => (
                    <tr key={String(pt.id)} className="border-b border-slate-100">
                      <td className="py-2 font-medium">{String(pt.complex_name)}</td>
                      <td>{String(pt.task_type)}</td>
                      <td>{String(pt.period_key)}</td>
                      <td>{String(pt.due_date).slice(0, 10)}</td>
                      <td>{String(pt.status)}</td>
                      <td>
                        {pt.status !== "completed" ? (
                          <button
                            type="button"
                            onClick={() => void postJson("/api/v1/preventive", { action: "complete", taskId: String(pt.id) }, "Preventive task completed.")}
                            className="rounded bg-[#262924] px-2 py-1 text-white"
                          >
                            Complete
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Business Rules &amp; SLA Configuration</h2>
              <button
                type="button"
                onClick={() =>
                  void postJson(
                    "/api/v1/admin/rules",
                    {
                      ruleKey: "sla_hours_by_priority",
                      valueJson: { emergency: 4, urgent: 24, standard: 72, preventive: 168 },
                    },
                    "SLA rule version saved."
                  )
                }
                className="rounded-lg bg-[#262924] px-3 py-1.5 text-xs font-semibold text-white"
              >
                Save Default SLA Rule
              </button>
            </div>
            {rules.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">Using built-in safe defaults (0 auto-approve limit, 4h/24h/72h/168h SLAs).</p>
            ) : (
              <table className="mt-4 w-full text-left text-xs">
                <thead><tr className="border-b text-slate-500"><th className="py-2">Rule Key</th><th>Version</th><th>Configuration</th></tr></thead>
                <tbody>
                  {rules.map((r) => (
                    <tr key={String(r.id)} className="border-b border-slate-100">
                      <td className="py-2 font-medium">{String(r.rule_key)}</td>
                      <td>v{String(r.version)}</td>
                      <td className="font-mono text-[11px]">{JSON.stringify(r.value_json)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
