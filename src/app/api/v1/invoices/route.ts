import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/session-guard";
import { approveVendorInvoice } from "@/lib/service-ops";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const approveSchema = z.object({
  vendorId: z.string().uuid(),
  workOrderId: z.string().uuid(),
  invoiceNumber: z.string().min(2).max(60),
  amountPaise: z.number().int().positive(),
});

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db } = await requireAdmin();
    const res = await db.query(
      `SELECT vi.*, o.display_name AS vendor_name
       FROM vendor_invoices vi
       JOIN vendors v ON v.id = vi.vendor_id
       JOIN organisations o ON o.id = v.organisation_id
       ORDER BY vi.created_at DESC LIMIT 100`
    );
    return NextResponse.json({ invoices: res.rows, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireAdmin();
    const body = await req.json();
    const parsed = approveSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid invoice payload.");
    }
    const res = await approveVendorInvoice(db, {
      ...parsed.data,
      actorAccountId: session.accountId,
      correlationId,
    });
    return NextResponse.json({ ...res, correlationId }, { status: 201 });
  } catch (err) {
    if (
      err instanceof Error &&
      ["WORK_ORDER_NOT_QA_COMPLETED", "INVOICE_EXCEEDS_APPROVED_QUOTE"].includes(err.message)
    ) {
      return jsonError(new ApiError(422, err.message, err.message), correlationId);
    }
    return jsonError(err, correlationId);
  }
}
