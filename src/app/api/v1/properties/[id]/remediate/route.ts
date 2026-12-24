import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/session-guard";
import { resolveRemediationAndReady } from "@/lib/rentals";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const correlationId = getCorrelationId(req);
  try {
    const { id } = await context.params;
    const { db, session } = await requireAdmin();
    const res = await resolveRemediationAndReady(db, {
      propertyId: id,
      actorAccountId: session.accountId,
      correlationId,
    });
    return NextResponse.json({ ...res, correlationId });
  } catch (err) {
    if (
      err instanceof Error &&
      ["OPEN_REMEDIATION_REQUESTS_EXIST", "COMPLETED_INSPECTION_REQUIRED"].includes(err.message)
    ) {
      return jsonError(new ApiError(409, err.message, err.message), correlationId);
    }
    return jsonError(err, correlationId);
  }
}
