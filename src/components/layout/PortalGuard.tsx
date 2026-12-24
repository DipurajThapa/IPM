import Link from "next/link";
import { cookies } from "next/headers";
import { getDb } from "@/db/client";
import { hasAnyActiveRole, resolveSession, type Role } from "@/lib/auth";
import { StatePanel } from "@/components/ui/StatePanel";

export async function PortalGuard({
  allowedRoles,
  portalTitle,
  children,
}: {
  allowedRoles: Role[];
  portalTitle: string;
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const db = await getDb();
  const session = await resolveSession(db, cookieStore.get("ipm_session")?.value);

  if (!session) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <StatePanel
          state="forbidden"
          title={`${portalTitle} — Sign In Required`}
          description="Please sign in with an authorised account to access this portal."
          action={
            <Link
              href="/account"
              className="inline-block rounded-lg bg-[#0b1f3a] px-4 py-2 text-sm font-semibold text-white"
            >
              Go to Portal Login
            </Link>
          }
        />
      </div>
    );
  }

  const ok = await hasAnyActiveRole(db, session.accountId, allowedRoles);
  if (!ok) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <StatePanel
          state="forbidden"
          title="Access Restricted"
          description="Your current role grants do not permit access to this portal."
        />
      </div>
    );
  }

  return <>{children}</>;
}
