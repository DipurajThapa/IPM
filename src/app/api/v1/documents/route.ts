import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/session-guard";
import { LocalVaultAdapter, uploadPrivateDocument } from "@/lib/vault";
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

    const bytes = Buffer.from(parsed.data.contentBase64, "base64");
    const vault = new LocalVaultAdapter();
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
