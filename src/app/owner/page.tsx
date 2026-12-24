import { PortalGuard } from "@/components/layout/PortalGuard";
import { OwnerPortalClient } from "@/components/portals/OwnerPortalClient";

export const dynamic = "force-dynamic";

export default function OwnerPortalPage() {
  return (
    <PortalGuard allowedRoles={["owner", "owner_rep", "admin"]} portalTitle="Owner Portal">
      <OwnerPortalClient />
    </PortalGuard>
  );
}
