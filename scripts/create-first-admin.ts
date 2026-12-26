import { createDbClient, runMigrations, type DbClient } from "@/db/client";
import { createPersonAndInvitation, inviteFirstAdmin } from "@/lib/auth";

/** pnpm admin:first "Full Name" you@example.com. Prints a one-time link; the password is chosen on the site.
 *  Add --reset when a staff member is locked out: they get a new link and manager access. */
async function main() {
  const [fullName, email] = process.argv.slice(2);
  if (!fullName || !email?.includes("@")) throw new Error('Give your name and email: pnpm admin:first "Full Name" you@example.com');
  const db = await createDbClient();
  try {
    await runMigrations(db);
    const { rawToken } = process.argv.includes("--reset") ? await reset(db, email) : await inviteFirstAdmin(db, { fullName, email });
    const site = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    console.log(`Open this link within 48 hours and choose your password. It works once.\n${new URL(`/accept-invite#${rawToken}`, site)}`);
  } finally {
    await db.close();
  }
}

async function reset(db: DbClient, email: string) {
  const found = await db.query<{ person_id: string; full_name: string }>(
    `SELECT p.id AS person_id, p.full_name FROM accounts a JOIN persons p ON p.id = a.person_id
     JOIN role_grants rg ON rg.account_id = a.id AND rg.role = 'admin' AND rg.revoked_at IS NULL WHERE LOWER(a.email) = LOWER($1)`,
    [email]
  );
  if (!found.rows[0]) throw new Error("No staff login uses that email.");
  await db.query(`UPDATE persons SET desk_limited = FALSE WHERE id = $1`, [found.rows[0].person_id]);
  return createPersonAndInvitation(db, { personId: found.rows[0].person_id, fullName: found.rows[0].full_name, email, role: "admin", scopeType: "global", correlationId: "server-reset" });
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
