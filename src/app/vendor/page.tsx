import { PortalGuard } from "@/components/layout/PortalGuard";
import { RepairerHome } from "@/components/portals/RepairerHome";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your jobs", robots: { index: false } };

export default function VendorPortalPage() {
  return <PortalGuard allowedRoles={["vendor_manager", "technician"]} portalTitle="Your jobs"><RepairerHome /></PortalGuard>;
}
