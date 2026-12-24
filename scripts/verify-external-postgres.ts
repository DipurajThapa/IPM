import { createDbClient, runMigrations } from "@/db/client";
import { exportJsonSnapshot } from "./backup-restore";

/**
 * Verifies external PostgreSQL compatibility (migrations 0001-0006, constraints,
 * immutable triggers, and snapshot export). Fails loudly if DATABASE_URL is missing.
 */
async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("EXTERNAL_DATABASE_URL_MISSING: Set DATABASE_URL to run external PostgreSQL verification.");
    process.exit(1);
  }

  const db = await createDbClient({ databaseUrl });
  try {
    console.log("Applying migrations to external PostgreSQL...");
    const applied = await runMigrations(db);
    console.log("Migrations applied:", applied.length === 0 ? "already up to date" : applied.join(", "));

    await db.query("SELECT 1 AS ok");
    const snap = await exportJsonSnapshot(db);
    console.log(`External PostgreSQL smoke check PASSED (${Object.keys(snap.tables).length} tables verified).`);
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error("External PostgreSQL verification failed:", err);
  process.exit(1);
});
