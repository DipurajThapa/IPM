import Link from "next/link";
import { cookies } from "next/headers";
import { MeProvider } from "@/components/kit/dash";
import { BUTTON } from "@/components/kit/look";
import { SITE } from "@/config/site";
import { getDb } from "@/db/client";
import { pageRoles, resolveSession, type Role } from "@/lib/auth";

function Stop({ title, text, link }: { title: string; text: string; link: string }) {
  return (
    <div className="mx-auto max-w-[1180px] px-4 py-20 sm:px-6">
      <h1 className="text-4xl font-bold">{title}</h1>
      <p className="mt-3 max-w-[60ch] text-lg text-muted">{text}</p>
      <Link href="/account" className={`mt-6 ${BUTTON.main}`}>{link}</Link>
    </div>
  );
}

export async function PortalGuard({ allowedRoles, portalTitle, children }: { allowedRoles: Role[]; portalTitle: string; children: React.ReactNode }) {
  const cookieStore = await cookies();
  const db = await getDb();
  const session = await resolveSession(db, cookieStore.get("ipm_session")?.value);
  if (!session) return <Stop title="Sign in first" text={`${portalTitle} is private. Sign in with the email Ibhan has for you.`} link="Sign in" />;
  const roles = await pageRoles(db, session.accountId, session.personId);
  if (!allowedRoles.some((role) => roles.includes(role))) {
    return <Stop title="This page is not for your login" text={`Go to your own page, or call us on ${SITE.phoneDisplay} if you think this is wrong.`} link="Go to my page" />;
  }
  const { rows: [person] } = await db.query<{ email: string | null; phone: string | null }>("SELECT email, phone FROM persons WHERE id = $1", [session.personId]);
  return <MeProvider me={{ name: session.fullName, email: person?.email ?? null, phone: person?.phone ?? null }}>{children}</MeProvider>;
}
