import type { DbClient } from "@/db/client";
import { releaseExpiredReservations } from "@/lib/listings";
import { generateRentCharge } from "@/lib/tenancy-finance";
import { queueVisitReminders } from "@/lib/visits";

/** Writes down this month's rent for every running tenancy, once. */
async function chargeThisMonth(db: DbClient): Promise<void> {
  const due = await db.query<{ id: string; property_id: string; rent: string; month: string; due_day: number }>(
    `SELECT t.id, t.property_id, t.monthly_rent_paise::text AS rent, t.rent_due_day AS due_day, TO_CHAR(NOW() AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS month
     FROM tenancies t
     WHERE t.status IN ('active', 'notice') AND (NOW() AT TIME ZONE 'Asia/Kolkata')::date BETWEEN t.start_date AND t.end_date
       AND NOT EXISTS (SELECT 1 FROM charges ch WHERE ch.tenancy_id = t.id AND ch.category = 'rent'
         AND ch.period_key = TO_CHAR(NOW() AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM'))`
  );
  for (const t of due.rows) {
    await generateRentCharge(db, {
      tenancyId: t.id, propertyId: t.property_id, periodKey: t.month, dueDate: `${t.month}-${String(t.due_day).padStart(2, "0")}`,
      amountPaise: Number(t.rent), actorAccountId: null, correlationId: `rent-due:${t.id}:${t.month}`,
    });
  }
}

/** The regular jobs. The worker runs them, and so does opening the staff desk. Running twice changes nothing. */
export async function runRounds(db: DbClient): Promise<void> {
  await queueVisitReminders(db);
  await releaseExpiredReservations(db);
  await chargeThisMonth(db);
}
