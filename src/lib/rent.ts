import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";
import { generateRentCharge } from "@/lib/tenancy-finance";

interface Actor { actorAccountId: string | null; correlationId: string }
interface Terms { start: string; end: string; rentPaise: number; dueDay: number; changes: { from: string; rentPaise: number }[] }

/** The rent in force today. An approved renewal changes it only from its own first day. Needs the tenancy as `t`. */
export const CURRENT_RENT = `COALESCE((SELECT r.new_rent_paise FROM tenancy_renewals r WHERE r.tenancy_id = t.id AND r.status = 'approved'
  AND r.starts_on <= (NOW() AT TIME ZONE 'Asia/Kolkata')::date ORDER BY r.starts_on DESC LIMIT 1), t.monthly_rent_paise)`;

/** A month's rent, by the day when the tenancy starts, ends or changes rent inside it. A part first month is due on the first day. */
export function rentForMonth(t: Terms, periodKey: string): { amountPaise: number; dueDate: string } {
  const [year, month] = periodKey.split("-").map(Number);
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const days = Array.from({ length }, (_, i) => `${periodKey}-${String(i + 1).padStart(2, "0")}`).filter((d) => d >= t.start && d <= t.end);
  if (days.length === 0) throw new Error("MONTH_OUTSIDE_TENANCY");
  const rentOn = (d: string) => t.changes.findLast((c) => c.from <= d)?.rentPaise ?? t.rentPaise;
  const total = days.reduce((sum, d) => sum + rentOn(d), 0);
  const startsPartWay = days[0] === t.start && !t.start.endsWith("-01");
  return { amountPaise: Math.round(total / length), dueDate: startsPartWay ? t.start : `${periodKey}-${String(t.dueDay).padStart(2, "0")}` };
}

async function loadTerms(tx: DbClient, tenancyId: string): Promise<Terms & { propertyId: string; status: string }> {
  const res = await tx.query<{ property_id: string; status: string; start: string; end: string; rent: string; due_day: number }>(
    `SELECT property_id, status, start_date::text AS start, end_date::text AS end, monthly_rent_paise::text AS rent, rent_due_day AS due_day
     FROM tenancies WHERE id = $1 AND status IN ('active', 'notice', 'ended') FOR UPDATE`,
    [tenancyId]
  );
  const t = res.rows[0];
  if (!t) throw new Error("NOT_OPEN");
  const changes = await tx.query<{ from: string; rent: string }>(
    `SELECT starts_on::text AS from, new_rent_paise::text AS rent FROM tenancy_renewals WHERE tenancy_id = $1 AND status = 'approved' ORDER BY starts_on`,
    [tenancyId]
  );
  return {
    propertyId: t.property_id, status: t.status, start: t.start, end: t.end, rentPaise: Number(t.rent), dueDay: t.due_day,
    changes: changes.rows.map((c) => ({ from: c.from, rentPaise: Number(c.rent) })),
  };
}

/** Writes down the rent for one month, once. After a tenant has left only months already written down can be paid. */
export async function chargeRent(db: DbClient, input: Actor & { tenancyId: string; periodKey: string }): Promise<{ chargeId: string; propertyId: string; created: boolean }> {
  return db.transaction(async (tx) => {
    const terms = await loadTerms(tx, input.tenancyId);
    const old = await tx.query<{ id: string; amount: string; status: string }>(
      `SELECT id, amount_paise::text AS amount, status FROM charges WHERE tenancy_id = $1 AND period_key = $2 AND category = 'rent'`,
      [input.tenancyId, input.periodKey]
    );
    const found = old.rows[0];
    if (terms.status === "ended") {
      if (!found) throw new Error("MONTH_OUTSIDE_TENANCY");
      return { chargeId: found.id, propertyId: terms.propertyId, created: false };
    }
    const due = rentForMonth(terms, input.periodKey);
    if (found) {
      // A renewal can add days to a month that was charged as the last, shorter one.
      if (found.status !== "waived" && due.amountPaise > Number(found.amount)) await raiseCharge(tx, input, { id: found.id, propertyId: terms.propertyId, from: Number(found.amount), to: due.amountPaise });
      return { chargeId: found.id, propertyId: terms.propertyId, created: false };
    }
    const made = await generateRentCharge(tx, { ...input, ...due, propertyId: terms.propertyId });
    return { ...made, propertyId: terms.propertyId };
  });
}

async function raiseCharge(tx: DbClient, input: Actor & { tenancyId: string }, c: { id: string; propertyId: string; from: number; to: number }): Promise<void> {
  await tx.query(
    `UPDATE charges SET amount_paise = $2::bigint, status = CASE WHEN status = 'paid' THEN 'partial' ELSE status END, version = version + 1, updated_at = NOW() WHERE id = $1`,
    [c.id, c.to]
  );
  await tx.query(
    `INSERT INTO ledger_entries (source_type, source_id, property_id, tenancy_id, account_code, direction, amount_paise, created_by)
     VALUES ('charge', $1, $2, $3, 'receivable_rent', 'debit', $4, $5)`,
    [c.id, c.propertyId, input.tenancyId, c.to - c.from, input.actorAccountId]
  );
  await recordAudit(tx, {
    actorAccountId: input.actorAccountId, scopeType: "tenancy", scopeId: input.tenancyId, entityType: "charge", entityId: c.id,
    action: "charge.raised_after_renewal", correlationId: input.correlationId, metadata: { from: c.from, to: c.to },
  });
}

/** Asks the owner about a renewal. Nothing about the tenancy changes until they say yes. */
export async function proposeRenewal(
  db: DbClient,
  input: { tenancyId: string; newEndDate: string; newMonthlyRentPaise: number; actorAccountId: string; correlationId: string }
): Promise<{ renewalId: string }> {
  return db.transaction(async (tx) => {
    const terms = await loadTerms(tx, input.tenancyId);
    if (terms.status === "ended") throw new Error("TENANCY_NOT_ACTIVE");
    if (input.newEndDate <= terms.end) throw new Error("RENEWAL_END_DATE_MUST_EXTEND_TERM");
    await tx.query(`UPDATE tenancy_renewals SET status = 'replaced' WHERE tenancy_id = $1 AND status = 'waiting'`, [input.tenancyId]);
    const made = await tx.query<{ id: string }>(
      `INSERT INTO tenancy_renewals (tenancy_id, starts_on, new_end_date, new_rent_paise, created_by)
       VALUES ($1, $2::date + 1, $3::date, $4, $5) RETURNING id`,
      [input.tenancyId, terms.end, input.newEndDate, input.newMonthlyRentPaise, input.actorAccountId]
    );
    await recordAudit(tx, {
      actorAccountId: input.actorAccountId, actorRole: "admin", scopeType: "property", scopeId: terms.propertyId, entityType: "renewal",
      entityId: made.rows[0].id, action: "renewal.sent_to_owner", correlationId: input.correlationId,
    });
    return { renewalId: made.rows[0].id };
  });
}

/** The owner said yes: the agreement runs on, and the new rent starts the day after the old one ends. */
export async function applyRenewal(tx: DbClient, renewalId: string, actor: Actor): Promise<void> {
  const res = await tx.query<{ id: string; month: string; charged: boolean }>(
    `UPDATE tenancies t SET end_date = r.new_end_date, status = 'active', version = t.version + 1, updated_at = NOW()
     FROM tenancy_renewals r
     WHERE r.id = $1 AND t.id = r.tenancy_id AND t.status IN ('active', 'notice') AND t.end_date = r.starts_on - 1
     RETURNING t.id, TO_CHAR(r.starts_on, 'YYYY-MM') AS month,
       EXISTS (SELECT 1 FROM charges ch WHERE ch.tenancy_id = t.id AND ch.category = 'rent' AND ch.period_key = TO_CHAR(r.starts_on, 'YYYY-MM')) AS charged`,
    [renewalId]
  );
  const t = res.rows[0];
  if (!t) throw new Error("NOT_OPEN");
  if (t.charged) await chargeRent(tx, { ...actor, tenancyId: t.id, periodKey: t.month });
}
