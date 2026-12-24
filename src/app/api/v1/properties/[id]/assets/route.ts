import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, requireSession } from "@/lib/session-guard";
import { hasScopedAccess } from "@/lib/auth";
import { addPropertyAsset, listPropertyAssets, updateKeyCustody } from "@/lib/properties";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("add"),
    assetType: z.enum(["key_set", "appliance", "fixture", "meter"]),
    label: z.string().min(2).max(120),
    conditionStatus: z.string().max(40).optional(),
    custodyHolder: z.string().max(120).optional().nullable(),
    restrictedAccessNote: z.string().max(500).optional().nullable(),
  }),
  z.object({
    action: z.literal("custody"),
    assetId: z.string().uuid(),
    custodyHolder: z.string().min(2).max(120),
    conditionStatus: z.string().max(40).optional(),
  }),
]);

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const correlationId = getCorrelationId(req);
  try {
    const { id } = await context.params;
    const { db, session } = await requireSession();
    const isAdmin = await hasScopedAccess(db, session.accountId, ["admin"]);
    const isOwner = await hasScopedAccess(db, session.accountId, ["owner", "owner_rep"], {
      scopeType: "property",
      scopeId: id,
    });
    if (!isAdmin && !isOwner) {
      throw new ApiError(403, "FORBIDDEN", "Access denied to property inventory.");
    }
    const assets = await listPropertyAssets(db, id, isAdmin);
    return NextResponse.json({ assets, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const correlationId = getCorrelationId(req);
  try {
    const { id } = await context.params;
    const { db, session } = await requireAdmin();
    const body = await req.json();
    const parsed = postSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid asset payload.");
    }

    if (parsed.data.action === "add") {
      const res = await addPropertyAsset(db, {
        propertyId: id,
        assetType: parsed.data.assetType,
        label: parsed.data.label,
        conditionStatus: parsed.data.conditionStatus,
        custodyHolder: parsed.data.custodyHolder,
        restrictedAccessNote: parsed.data.restrictedAccessNote,
        actorAccountId: session.accountId,
        correlationId,
      });
      return NextResponse.json({ ...res, correlationId }, { status: 201 });
    }

    await updateKeyCustody(db, {
      assetId: parsed.data.assetId,
      propertyId: id,
      custodyHolder: parsed.data.custodyHolder,
      conditionStatus: parsed.data.conditionStatus,
      actorAccountId: session.accountId,
      correlationId,
    });
    return NextResponse.json({ ok: true, correlationId });
  } catch (err) {
    if (err instanceof Error && err.message === "ASSET_NOT_FOUND") {
      return jsonError(new ApiError(404, "NOT_FOUND", "Property asset not found."), correlationId);
    }
    return jsonError(err, correlationId);
  }
}
