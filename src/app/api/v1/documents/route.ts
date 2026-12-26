import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/session-guard";
import { hasScopedAccess } from "@/lib/auth";
import { createVaultAdapterFromEnv, uploadPrivateDocument, isWhatItSays } from "@/lib/vault";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const uploadSchema = z.object({
  classification: z.enum([
    "public_listing_media",
    "inspection_photo",
    "agreement",
    "verification_evidence",
    "work_order_evidence",
    "invoice",
    "statement",
    "general",
  ]),
  ownerEntityType: z.string().min(2).max(50),
  ownerEntityId: z.string().uuid(),
  originalFilename: z.string().min(1).max(200),
  mimeType: z.string().min(3).max(100),
  contentBase64: z.string().min(1),
  accessPolicy: z.enum(["private", "public_approved"]).optional(),
});

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireSession();
    const body = await req.json();
    const parsed = uploadSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid document payload.");
    }

    const isAdmin = await hasScopedAccess(db, session.accountId, ["admin"]);
    if (parsed.data.accessPolicy === "public_approved" && !isAdmin) {
      throw new ApiError(403, "FORBIDDEN", "Only admins may upload public_approved media.");
    }

    if (!isAdmin) {
      let authorized = false;
      if (parsed.data.ownerEntityType === "property") {
        authorized = await hasScopedAccess(db, session.accountId, ["owner", "owner_rep"], {
          scopeType: "property",
          scopeId: parsed.data.ownerEntityId,
        });
      } else if (parsed.data.ownerEntityType === "tenancy") {
        authorized = await hasScopedAccess(db, session.accountId, ["tenant", "owner", "owner_rep"], {
          scopeType: "tenancy",
          scopeId: parsed.data.ownerEntityId,
        });
      } else if (parsed.data.ownerEntityType === "work_order") {
        authorized = await hasScopedAccess(db, session.accountId, ["vendor_manager", "technician"], {
          scopeType: "work_order",
          scopeId: parsed.data.ownerEntityId,
        }) || (await db.query(
          `SELECT 1 FROM work_orders w JOIN vendors v ON v.id = w.vendor_id AND v.status = 'active'
             JOIN role_grants rg ON rg.scope_type = 'organisation' AND rg.scope_id = v.organisation_id
           WHERE w.id = $1 AND rg.account_id = $2 AND rg.role = 'vendor_manager' AND rg.revoked_at IS NULL AND (rg.effective_until IS NULL OR rg.effective_until > NOW())`,
          [parsed.data.ownerEntityId, session.accountId]
        )).rows.length > 0;
      }
      if (!authorized) {
        throw new ApiError(403, "FORBIDDEN", "Not authorised to attach documents to this entity.");
      }
    }

    const bytes = Buffer.from(parsed.data.contentBase64, "base64");
    if (!isWhatItSays(parsed.data.mimeType, bytes)) throw new Error("NOT_THAT_FILE");
    const vault = createVaultAdapterFromEnv();
    const res = await uploadPrivateDocument(db, vault, {
      classification: parsed.data.classification,
      ownerEntityType: parsed.data.ownerEntityType,
      ownerEntityId: parsed.data.ownerEntityId,
      originalFilename: parsed.data.originalFilename,
      mimeType: parsed.data.mimeType,
      bytes,
      uploadedByAccountId: session.accountId,
      accessPolicy: parsed.data.accessPolicy,
      correlationId,
    });

    return NextResponse.json({ ...res, correlationId }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && (err.message === "UNSUPPORTED_FILE_TYPE" || err.message === "INVALID_FILE_SIZE")) {
      return jsonError(new ApiError(422, err.message, "Unsupported file type or invalid file size."), correlationId);
    }
    return jsonError(err, correlationId);
  }
}
