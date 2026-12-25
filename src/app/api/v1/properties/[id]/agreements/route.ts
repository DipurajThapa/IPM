import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/session-guard";
import { activateManagementAgreement, createManagementAgreementDraft } from "@/lib/properties";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    ownerPersonId: z.string().uuid(),
    serviceScope: z.enum(["full_management", "leasing_only", "maintenance_only"]),
    feeType: z.enum(["percentage", "fixed_paise"]),
    feeValue: z.number().nonnegative().multipleOf(0.01),
    approvalLimitPaise: z.number().int().nonnegative().optional(),
    signedDocumentId: z.string().uuid().optional().nullable(),
  }),
  z.object({
    action: z.literal("activate"),
    agreementId: z.string().uuid(),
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
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid agreement payload.");
    }

    if (parsed.data.action === "create") {
      const res = await createManagementAgreementDraft(db, {
        propertyId: id,
        ownerPersonId: parsed.data.ownerPersonId,
        serviceScope: parsed.data.serviceScope,
        feeType: parsed.data.feeType,
        feeValue: parsed.data.feeValue,
        approvalLimitPaise: parsed.data.approvalLimitPaise,
        signedDocumentId: parsed.data.signedDocumentId,
        actorAccountId: session.accountId,
        correlationId,
      });
      return NextResponse.json({ ...res, correlationId }, { status: 201 });
    }

    await activateManagementAgreement(db, {
      agreementId: parsed.data.agreementId,
      actorAccountId: session.accountId,
      correlationId,
    });
    return NextResponse.json({ ok: true, correlationId });
  } catch (err) {
    if (
      err instanceof Error &&
      ["SIGNED_AGREEMENT_REQUIRED", "VERIFIED_OWNERSHIP_REQUIRED"].includes(err.message)
    ) {
      return jsonError(new ApiError(422, err.message, err.message), correlationId);
    }
    return jsonError(err, correlationId);
  }
}
