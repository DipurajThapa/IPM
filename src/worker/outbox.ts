import { getDb } from "@/db/client";
import { runOutbox } from "@/lib/outbox-handlers";
import { runRounds } from "@/lib/rounds";

/** Run every few minutes: sends enquiries to the CRM, queues visit reminders, frees expired holds and writes down rent due. */
async function main() {
  const db = await getDb();
  try {
    await runRounds(db);
    console.log("Outbox batch result:", await runOutbox(db));
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error("Outbox worker failed:", err);
  process.exit(1);
});
