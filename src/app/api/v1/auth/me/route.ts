import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { resolveSession } from "@/lib/auth";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const cookieStore = await cookies();
    const rawToken = cookieStore.get("ipm_session")?.value;
    const db = await getDb();
    const session = await resolveSession(db, rawToken);
    if (!session) {
      throw new ApiError(401, "UNAUTHORIZED", "Authentication required.");
    }

    const grantsRes = await db.query<{ role: string; scope_type: string; scope_id: string | null }>(
      `SELECT role, scope_type, scope_id
       FROM role_grants
       WHERE account_id = $1
         AND revoked_at IS NULL
         AND effective_from <= NOW()
         AND (effective_until IS NULL OR effective_until > NOW())`,
      [session.accountId]
    );

    return NextResponse.json({
      accountId: session.accountId,
      personId: session.personId,
      email: session.email,
      fullName: session.fullName,
      grants: grantsRes.rows,
      correlationId,
    });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
