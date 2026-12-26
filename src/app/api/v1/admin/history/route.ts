import { NextResponse } from "next/server";
import { requireManager } from "@/lib/session-guard";
import { getCorrelationId, jsonError } from "@/lib/api-helpers";

const PAGE = 100;

/** Who did what, newest first. */
export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db } = await requireManager();
    const asked = Number(new URL(req.url).searchParams.get("rows"));
    const limit = Number.isInteger(asked) && asked > 0 ? Math.min(asked, 5000) : PAGE;
    const res = await db.query(
      `SELECT e.id, e.occurred_at, e.action, COALESCE(p.full_name, 'The website') AS who
       FROM audit_events e LEFT JOIN accounts a ON a.id = e.actor_account_id LEFT JOIN persons p ON p.id = a.person_id
       WHERE e.action <> 'document.accessed' ORDER BY e.occurred_at DESC, e.id LIMIT $1`,
      [limit]
    );
    return NextResponse.json({ events: res.rows, more: res.rows.length === limit, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
