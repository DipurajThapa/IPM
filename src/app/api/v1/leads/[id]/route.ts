import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/session-guard";
import { convertLeadToPerson, mergeDuplicateLead, qualifyLead } from "@/lib/leads";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("qualify"),
    nextStatus: z.enum(["validated", "qualified", "contact_scheduled", "lost", "withdrawn"]),
    expectedVersion: z.number().int().positive(),
    notes: z.string().optional(),
  }),
  z.object({
    action: z.literal("convert"),
  }),
  z.object({
    action: z.literal("merge"),
    canonicalLeadId: z.string().uuid(),
    reason: z.string().min(2),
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
    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid lead action.");
    }

    if (parsed.data.action === "qualify") {
      await qualifyLead(db, {
        leadId: id,
        nextStatus: parsed.data.nextStatus,
        expectedVersion: parsed.data.expectedVersion,
        actorAccountId: session.accountId,
        notes: parsed.data.notes,
        correlationId,
      });
      return NextResponse.json({ ok: true, correlationId });
    }

    if (parsed.data.action === "convert") {
      const res = await convertLeadToPerson(db, {
        leadId: id,
        actorAccountId: session.accountId,
        correlationId,
      });
      return NextResponse.json({ ...res, correlationId });
    }

    await mergeDuplicateLead(db, {
      duplicateLeadId: id,
      canonicalLeadId: parsed.data.canonicalLeadId,
      actorAccountId: session.accountId,
      reason: parsed.data.reason,
      correlationId,
    });
    return NextResponse.json({ ok: true, correlationId });
  } catch (err) {
    if (err instanceof Error && err.message === "VERSION_CONFLICT") {
      return jsonError(new ApiError(409, "VERSION_CONFLICT", "Record modified concurrently."), correlationId);
    }
    if (err instanceof Error && err.message === "LEAD_NOT_FOUND") {
      return jsonError(new ApiError(404, "NOT_FOUND", "Lead not found."), correlationId);
    }
    return jsonError(err, correlationId);
  }
}
