import { PortalGuard } from "@/components/layout/PortalGuard";
import { AdminConsole } from "@/components/portals/AdminConsole";

export const dynamic = "force-dynamic";

export default function AdminPortalPage() {
  return (
    <PortalGuard allowedRoles={["admin"]} portalTitle="IPM Operator Console">
      <AdminConsole />
    </PortalGuard>
  );
}
