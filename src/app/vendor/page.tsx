import { PortalGuard } from "@/components/layout/PortalGuard";
import { VendorPortalClient } from "@/components/portals/VendorPortalClient";

export const dynamic = "force-dynamic";

export default function VendorPortalPage() {
  return (
    <PortalGuard
      allowedRoles={["vendor_manager", "technician", "admin"]}
      portalTitle="Vendor & Technician Portal"
    >
      <VendorPortalClient />
    </PortalGuard>
  );
}
