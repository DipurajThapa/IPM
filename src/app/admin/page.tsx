import { PortalGuard } from "@/components/layout/PortalGuard";

export const dynamic = "force-dynamic";

export default function AdminPortalPage() {
  return (
    <PortalGuard allowedRoles={["admin"]} portalTitle="IPM Operator Console">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-bold text-slate-900">IPM Operator Console</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage leads, verified properties, tenancies, service desk work orders, and financial
          reconciliation.
        </p>
      </div>
    </PortalGuard>
  );
}
