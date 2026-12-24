import { PortalGuard } from "@/components/layout/PortalGuard";

export const dynamic = "force-dynamic";

export default function TenantPortalPage() {
  return (
    <PortalGuard allowedRoles={["tenant", "admin"]} portalTitle="Tenant Portal">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-bold text-slate-900">Tenant Portal</h1>
        <p className="mt-1 text-sm text-slate-600">
          View your active tenancy agreement, rent schedule, payment receipts, and service requests.
        </p>
      </div>
    </PortalGuard>
  );
}
