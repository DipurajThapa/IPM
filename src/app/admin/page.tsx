import { StaffDesk } from "@/components/desk/StaffDesk";
import { PortalGuard } from "@/components/layout/PortalGuard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Staff desk", robots: { index: false } };

export default function AdminPortalPage() {
  return <PortalGuard allowedRoles={["admin"]} portalTitle="Staff desk"><StaffDesk /></PortalGuard>;
}
