import type { DbClient } from "@/db/client";
import { queueFollowUps } from "@/lib/follow-up";
import { sendAutomatic } from "@/lib/mail";
import { queueMatches, queueTurnNotices } from "@/lib/notices";
import { releaseExpiredReservations } from "@/lib/listings";
import { purgeErasedFiles } from "@/lib/people-records";
import { chargeMonthsOwed } from "@/lib/rent";
import { queueVisitReminders } from "@/lib/visits";

/** The regular jobs. The worker runs them, and so does opening the staff desk. Running twice changes nothing. */
export async function runRounds(db: DbClient): Promise<void> {
  await queueVisitReminders(db);
  await releaseExpiredReservations(db);
  await chargeMonthsOwed(db);
  await queueFollowUps(db);
  await queueMatches(db);
  await queueTurnNotices(db);
  await sendAutomatic(db);
  await purgeErasedFiles(db);
}
