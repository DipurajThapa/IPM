import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/session-guard";
import { offboardOwnerManagement } from "@/lib/properties";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const offboardSchema = z.object({
  ownerPersonId: z.string().uuid(),
  reason: z.string().min(3).max(500),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const correlationId = getCorrelationId(req);
  try {
    const { id } = await context.params;
    const { db, session } = await requireAdmin();
    const body = await req.json();
    const parsed = offboardSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid offboard payload.");
    }

    const res = await offboardOwnerManagement(db, {
      propertyId: id,
      ownerPersonId: parsed.data.ownerPersonId,
      reason: parsed.data.reason,
      actorAccountId: session.accountId,
      correlationId,
    });
    return NextResponse.json({ ...res, correlationId });
  } catch (err) {
    if (err instanceof Error && err.message === "ACTIVE_TENANCY_MUST_BE_HANDED_OVER_OR_ENDED") {
      return jsonError(new ApiError(409, err.message, "Cannot offboard property while an active tenancy exists."), correlationId);
    }
    return jsonError(err, correlationId);
  }
}
