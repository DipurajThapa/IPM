import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { SignInForm } from "@/components/account/SignInForm";
import { SignOut } from "@/components/account/SignOut";
import { BUTTON, LINK } from "@/components/kit/look";
import { pagesFor } from "@/config/my-pages";
import { SITE, whatsappLink } from "@/config/site";
import { getDb } from "@/db/client";
import { resolveSession } from "@/lib/auth";

export const metadata: Metadata = { title: "Login", robots: { index: false } };

export default async function AccountPage() {
  const db = await getDb();
  const session = await resolveSession(db, (await cookies()).get("ipm_session")?.value);
  if (!session) {
    return (
      <div className="mx-auto grid max-w-[1000px] gap-12 px-4 py-14 sm:px-6 md:grid-cols-2 lg:py-20">
        <div>
          <h1 className="text-4xl font-bold">Sign in</h1>
          <p className="mb-8 mt-3 text-lg text-muted">For owners, tenants, repairers and staff.</p>
          <SignInForm />
        </div>
        <div className="space-y-8 md:border-l md:border-line md:pl-12">
          <div>
            <h2 className="text-xl font-bold">Forgot your password?</h2>
            <p className="mt-2 text-muted">
              Call <a href={SITE.phoneHref} className={LINK}>{SITE.phoneDisplay}</a> or{" "}
              <a href={whatsappLink("Hello Ibhan, I need a new password link for my login.")} className={LINK}>send a WhatsApp</a> from
              the number we have for you. We send you a link to choose a new one.
            </p>
          </div>
          <div>
            <h2 className="text-xl font-bold">No login yet?</h2>
            <p className="mt-2 text-muted">
              You get one when Ibhan sends you an offer or you move into a flat. Own a flat? <Link href="/rent-out" className={LINK}>Tell us about it</Link>.
              Looking for one? <Link href="/rentals" className={LINK}>See flats for rent</Link>. You do not need a login to visit or apply.
            </p>
          </div>
        </div>
      </div>
    );
  }
  const grants = await db.query<{ role: string }>(
    `SELECT DISTINCT role FROM role_grants WHERE account_id = $1 AND revoked_at IS NULL AND effective_from <= NOW()
       AND (effective_until IS NULL OR effective_until > NOW())`,
    [session.accountId]
  );
  const pages = pagesFor(grants.rows.map((g) => g.role));
  return (
    <div className="mx-auto max-w-[1000px] px-4 py-14 sm:px-6 lg:py-20">
      <h1 className="text-4xl font-bold">Hello, {session.fullName}</h1>
      <p className="mt-2 text-muted">You are signed in as {session.email}.</p>
      <div className="mt-8 flex flex-wrap items-start gap-3">
        {pages.map((p) => <Link key={p.href} href={p.href} className={BUTTON.main}>{p.name}</Link>)}
        <SignOut />
      </div>
      {pages.length === 0 ? <p className="mt-6">No page is linked to your login at the moment. Call us on {SITE.phoneDisplay}.</p> : null}
    </div>
  );
}
