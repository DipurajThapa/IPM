import crypto from "crypto";
import type { DbClient } from "@/db/client";

interface Limit { name: string; max: number; minutes: number }

async function count(db: DbClient, key: string, minutes: number): Promise<number> {
  const res = await db.query<{ hits: number }>(
    `INSERT INTO request_counts (key, window_start)
     VALUES ($1, date_bin(($2 || ' minutes')::interval, NOW(), TIMESTAMPTZ '2026-01-01'))
     ON CONFLICT (key, window_start) DO UPDATE SET hits = request_counts.hits + 1
     RETURNING hits`,
    [key, String(minutes)]
  );
  return res.rows[0].hits;
}

/** Limits one visitor. The address is hashed, so the table never holds it. */
// ponytail: trusts x-forwarded-for, which a caller can fake unless the host overwrites it. withinTotal caps the cost.
export async function limitVisitor(db: DbClient, req: Request, limit: Limit): Promise<void> {
  const address = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
  const key = `${limit.name}:${crypto.createHash("sha256").update(address).digest("hex").slice(0, 32)}`;
  if ((await count(db, key, limit.minutes)) > limit.max) throw new Error("TOO_MANY_REQUESTS");
}

/** Limits everyone together. Used where each request costs money. */
export async function withinTotal(db: DbClient, limit: Limit): Promise<boolean> {
  return (await count(db, `${limit.name}:all`, limit.minutes)) <= limit.max;
}
