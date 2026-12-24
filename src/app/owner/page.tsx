import { PortalGuard } from "@/components/layout/PortalGuard";

export const dynamic = "force-dynamic";

export default function OwnerPortalPage() {
  return (
    <PortalGuard allowedRoles={["owner", "owner_rep", "admin"]} portalTitle="Owner Portal">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-bold text-slate-900">Owner Portal</h1>
        <p className="mt-1 text-sm text-slate-600">
          View your assigned properties, inspection reports, repair approvals, and reconciled
          monthly statements.
        </p>
      </div>
    </PortalGuard>
  );
}
