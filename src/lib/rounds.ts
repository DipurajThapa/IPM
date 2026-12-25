import type { DbClient } from "@/db/client";
import { releaseExpiredReservations } from "@/lib/listings";
import { chargeMonthsOwed } from "@/lib/rent";
import { queueVisitReminders } from "@/lib/visits";

/** The regular jobs. The worker runs them, and so does opening the staff desk. Running twice changes nothing. */
export async function runRounds(db: DbClient): Promise<void> {
  await queueVisitReminders(db);
  await releaseExpiredReservations(db);
  await chargeMonthsOwed(db);
}
