import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/session-guard";
import { addOwnershipRecord, verifyOwnership } from "@/lib/properties";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("add"),
    personId: z.string().uuid(),
    relationshipType: z.enum(["owner", "authorised_rep"]),
    authorityScope: z.string().optional(),
    evidenceDocumentId: z.string().uuid().optional().nullable(),
  }),
  z.object({
    action: z.literal("verify"),
    ownershipId: z.string().uuid(),
    decision: z.enum(["verified", "rejected"]),
  }),
]);

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const correlationId = getCorrelationId(req);
  try {
    const { id } = await context.params;
    const { db, session } = await requireAdmin();
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid ownership payload.");
    }

    if (parsed.data.action === "add") {
      const res = await addOwnershipRecord(db, {
        propertyId: id,
        personId: parsed.data.personId,
        relationshipType: parsed.data.relationshipType,
        authorityScope: parsed.data.authorityScope,
        evidenceDocumentId: parsed.data.evidenceDocumentId,
        actorAccountId: session.accountId,
        correlationId,
      });
      return NextResponse.json({ ...res, correlationId }, { status: 201 });
    }

    await verifyOwnership(db, {
      ownershipId: parsed.data.ownershipId,
      decision: parsed.data.decision,
      verifierAccountId: session.accountId,
      correlationId,
    });
    return NextResponse.json({ ok: true, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
