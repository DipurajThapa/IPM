import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { hashToken, resolveSession } from "@/lib/auth";
import { getCorrelationId, jsonError } from "@/lib/api-helpers";

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const cookieStore = await cookies();
    const rawToken = cookieStore.get("ipm_session")?.value;
    if (rawToken) {
      const db = await getDb();
      const session = await resolveSession(db, rawToken);
      if (session) {
        await db.query(`UPDATE sessions SET revoked_at = NOW() WHERE token_hash = $1`, [
          hashToken(rawToken),
        ]);
      }
      cookieStore.delete("ipm_session");
    }
    return NextResponse.json({ ok: true, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
