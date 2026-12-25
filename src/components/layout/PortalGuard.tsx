import Link from "next/link";
import { cookies } from "next/headers";
import { SignOut } from "@/components/account/SignOut";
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
  return (
    <>
      <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-end gap-x-4 px-4 pt-3 text-sm sm:px-6">
        <span className="text-muted">{session.fullName}</span><SignOut />
      </div>
      {children}
    </>
  );
}
