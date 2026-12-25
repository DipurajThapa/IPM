import { createDbClient, runMigrations } from "@/db/client";
import { inviteFirstAdmin } from "@/lib/auth";

/** pnpm admin:first "Full Name" you@example.com. Prints a one-time link; the password is chosen on the site. */
async function main() {
  const [fullName, email] = process.argv.slice(2);
  if (!fullName || !email?.includes("@")) throw new Error('Give your name and email: pnpm admin:first "Full Name" you@example.com');
  const db = await createDbClient();
  try {
    await runMigrations(db);
    const { rawToken } = await inviteFirstAdmin(db, { fullName, email });
    const site = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    console.log(`Open this link within 48 hours and choose your password. It works once.\n${new URL(`/accept-invite#${rawToken}`, site)}`);
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
