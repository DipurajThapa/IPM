import { PortalGuard } from "@/components/layout/PortalGuard";
import { TenantPortalClient } from "@/components/portals/TenantPortalClient";

export const dynamic = "force-dynamic";

export default function TenantPortalPage() {
  return (
    <PortalGuard allowedRoles={["tenant", "admin"]} portalTitle="Tenant Portal">
      <TenantPortalClient />
    </PortalGuard>
  );
}
