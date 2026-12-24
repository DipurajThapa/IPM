import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { resolveSession } from "@/lib/auth";
import { createVaultAdapterFromEnv, retrieveAuthorizedDocument } from "@/lib/vault";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const correlationId = getCorrelationId(req);
  try {
    const { id } = await context.params;
    const cookieStore = await cookies();
    const rawToken = cookieStore.get("ipm_session")?.value;
    const db = await getDb();
    const session = await resolveSession(db, rawToken);
    const vault = createVaultAdapterFromEnv();

    const doc = await retrieveAuthorizedDocument(db, vault, {
      documentId: id,
      requestingAccountId: session?.accountId ?? null,
      correlationId,
    });

    return new NextResponse(new Uint8Array(doc.bytes), {
      status: 200,
      headers: {
        "Content-Type": doc.mimeType,
        "Content-Disposition": `inline; filename="${doc.filename}"`,
        "Cache-Control": doc.isPublic ? "public, max-age=3600" : "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    if (err instanceof Error && err.message === "DOCUMENT_NOT_FOUND") {
      return jsonError(new ApiError(404, "NOT_FOUND", "Document not found"), correlationId);
    }
    return jsonError(err, correlationId);
  }
}
