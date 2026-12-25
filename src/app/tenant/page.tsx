import { PortalGuard } from "@/components/layout/PortalGuard";
import { TenantHome } from "@/components/portals/TenantHome";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your home", robots: { index: false } };

export default function TenantPortalPage() {
  return <PortalGuard allowedRoles={["tenant"]} portalTitle="Your home"><TenantHome /></PortalGuard>;
}
