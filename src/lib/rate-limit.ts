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

/**
 * The visitor's address as the host saw it. CLIENT_ADDRESS_HEADER names the header the host always sets itself, such as fly-client-ip.
 * Without it, the last x-forwarded-for entry is used: the nearest proxy adds that one, and a caller can fake those before it.
 */
export function clientAddress(req: Request): string | undefined {
  const own = process.env.CLIENT_ADDRESS_HEADER;
  if (own) return req.headers.get(own)?.trim() || undefined;
  return req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || undefined;
}

/** Limits one visitor. The address is hashed, so the table never holds it. */
export async function limitVisitor(db: DbClient, req: Request, limit: Limit): Promise<void> {
  const address = clientAddress(req) ?? "unknown";
  const key = `${limit.name}:${crypto.createHash("sha256").update(address).digest("hex").slice(0, 32)}`;
  if ((await count(db, key, limit.minutes)) > limit.max) throw new Error("TOO_MANY_REQUESTS");
}

/** Limits everyone together. Used where each request costs money. */
export async function withinTotal(db: DbClient, limit: Limit): Promise<boolean> {
  return (await count(db, `${limit.name}:all`, limit.minutes)) <= limit.max;
}

const LOGIN_MINUTES = 15;
const FAILURES_FROM_ONE_ADDRESS = 10;
const FAILURES_FROM_ANYWHERE = 50;

/** Counted before the password is checked, so guesses sent at the same moment all count. Works the same whether or not the account exists. */
export async function startLogin(db: DbClient, emailHash: string, address = "unknown"): Promise<{ succeeded: () => Promise<void> }> {
  const here = `login:${emailHash}:${crypto.createHash("sha256").update(address).digest("hex").slice(0, 32)}`;
  const anywhere = `login:${emailHash}`;
  // The wider count only grows for guesses the narrow limit let through, so one address cannot lock the owner out elsewhere.
  if ((await count(db, here, LOGIN_MINUTES)) > FAILURES_FROM_ONE_ADDRESS) throw new Error("TOO_MANY_ATTEMPTS");
  if ((await count(db, anywhere, LOGIN_MINUTES)) > FAILURES_FROM_ANYWHERE) throw new Error("TOO_MANY_ATTEMPTS");
  return {
    succeeded: async () => {
      await db.query(
        `UPDATE request_counts r SET hits = GREATEST(hits - 1, 0)
         WHERE key = ANY($1::text[]) AND window_start = (SELECT MAX(window_start) FROM request_counts WHERE key = r.key)`,
        [[here, anywhere]]
      );
    },
  };
}
