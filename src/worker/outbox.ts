import { getDb } from "@/db/client";
import { processOutboxBatch } from "@/lib/outbox";

async function main() {
  const db = await getDb();
  try {
    const result = await processOutboxBatch(db, {
      "lead.created": async (event) => {
        // S1 will plug in Zoho CRM Free adapter; S0 logs structured delivery
        console.log(`[outbox] processed lead.created id=${event.entity_id}`);
      },
    });
    console.log("Outbox batch result:", result);
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error("Outbox worker failed:", err);
  process.exit(1);
});
