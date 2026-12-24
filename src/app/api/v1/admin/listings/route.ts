import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/session-guard";
import { createListingDraft, publishListing } from "@/lib/rentals";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    propertyId: z.string().uuid(),
    publicSlug: z.string().min(3).max(120),
    headline: z.string().min(5).max(160),
    description: z.string().min(10).max(2000),
    monthlyRentPaise: z.number().int().positive(),
    securityDepositPaise: z.number().int().nonnegative(),
    availableFrom: z.string().min(8),
  }),
  z.object({
    action: z.literal("publish"),
    listingId: z.string().uuid(),
  }),
]);

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db } = await requireAdmin();
    const res = await db.query(
      `SELECT l.*, p.private_unit_ref, p.readiness_status, p.occupancy_status, c.name AS complex_name
       FROM listings l
       JOIN properties p ON p.id = l.property_id
       JOIN complexes c ON c.id = p.complex_id
       ORDER BY l.created_at DESC LIMIT 100`
    );
    return NextResponse.json({ listings: res.rows, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireAdmin();
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid listing payload.");
    }

    if (parsed.data.action === "create") {
      const res = await createListingDraft(db, {
        ...parsed.data,
        actorAccountId: session.accountId,
        correlationId,
      });
      return NextResponse.json({ ...res, correlationId }, { status: 201 });
    }

    await publishListing(db, {
      listingId: parsed.data.listingId,
      actorAccountId: session.accountId,
      correlationId,
    });
    return NextResponse.json({ ok: true, correlationId });
  } catch (err) {
    if (err instanceof Error && err.message === "PROPERTY_NOT_READY_FOR_PUBLICATION") {
      return jsonError(new ApiError(422, err.message, "Property must pass readiness inspection before publishing."), correlationId);
    }
    return jsonError(err, correlationId);
  }
}
