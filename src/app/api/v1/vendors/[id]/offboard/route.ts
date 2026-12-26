import { NextResponse } from "next/server";
import { z } from "zod";
import { requireManager } from "@/lib/session-guard";
import { offboardVendor } from "@/lib/service-ops";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const schema = z.object({
  reassignToVendorId: z.string().uuid().optional().nullable(),
  reason: z.string().min(3).max(500),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const correlationId = getCorrelationId(req);
  try {
    const { id } = await context.params;
    const { db, session } = await requireManager();
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid vendor offboard payload.");
    }
    const res = await offboardVendor(db, {
      vendorId: id,
      reassignToVendorId: parsed.data.reassignToVendorId,
      reason: parsed.data.reason,
      actorAccountId: session.accountId,
      correlationId,
    });
    return NextResponse.json({ ...res, correlationId });
  } catch (err) {
    if (err instanceof Error && err.message === "VENDOR_NOT_FOUND") {
      return jsonError(new ApiError(404, "NOT_FOUND", "Active vendor not found."), correlationId);
    }
    if (err instanceof Error && err.message === "REASSIGN_TARGET_VENDOR_NOT_ACTIVE") {
      return jsonError(new ApiError(422, err.message, "Target vendor is not active."), correlationId);
    }
    return jsonError(err, correlationId);
  }
}
