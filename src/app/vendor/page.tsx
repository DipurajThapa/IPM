import { PortalGuard } from "@/components/layout/PortalGuard";

export const dynamic = "force-dynamic";

export default function VendorPortalPage() {
  return (
    <PortalGuard
      allowedRoles={["vendor_manager", "technician", "admin"]}
      portalTitle="Vendor & Technician Portal"
    >
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-bold text-slate-900">Vendor & Technician Portal</h1>
        <p className="mt-1 text-sm text-slate-600">
          Review assigned work orders, submit quotes, upload completion evidence, and track invoice
          approvals.
        </p>
      </div>
    </PortalGuard>
  );
}
