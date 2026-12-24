import { PortalGuard } from "@/components/layout/PortalGuard";
import { OwnerHome } from "@/components/portals/OwnerHome";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your flats", robots: { index: false } };

export default function OwnerPortalPage() {
  return <PortalGuard allowedRoles={["owner", "owner_rep"]} portalTitle="Your flats"><OwnerHome /></PortalGuard>;
}
