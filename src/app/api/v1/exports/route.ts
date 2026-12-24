import { NextResponse } from "next/server";
import { requireSession } from "@/lib/session-guard";
import { exportAuthorisedCsv } from "@/lib/exports";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireSession();
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type");
    if (type !== "owner_statements" && type !== "vendor_payables" && type !== "admin_audit") {
      throw new ApiError(422, "VALIDATION_ERROR", "Valid export type is required.");
    }

    const result = await exportAuthorisedCsv(db, {
      type,
      requestingAccountId: session.accountId,
      requestingPersonId: session.personId,
      correlationId,
    });

    return new NextResponse(result.csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${result.filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
