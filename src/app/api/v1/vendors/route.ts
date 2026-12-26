import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAnyRole, requireManager } from "@/lib/session-guard";
import { hasScopedAccess } from "@/lib/auth";
import { registerAndApproveVendor } from "@/lib/service-ops";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const createVendorSchema = z.object({
  legalName: z.string().min(2).max(120),
  displayName: z.string().min(2).max(120),
  serviceCategories: z.array(z.string().min(2)).min(1),
  coverageLocalities: z.array(z.string().min(2)).min(1),
});

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireAnyRole(["admin", "vendor_manager"]);
    const staff = await hasScopedAccess(db, session.accountId, ["admin"]);
    // A repairer sees their own firm only.
    const res = await db.query(
      `SELECT v.*, o.legal_name, o.display_name
       FROM vendors v JOIN organisations o ON o.id = v.organisation_id
       WHERE $1 OR EXISTS (SELECT 1 FROM role_grants rg WHERE rg.account_id = $2 AND rg.scope_type = 'organisation' AND rg.scope_id = o.id AND rg.revoked_at IS NULL AND (rg.effective_until IS NULL OR rg.effective_until > NOW()))
       ORDER BY v.created_at DESC LIMIT 100`,
      [staff, session.accountId]
    );
    return NextResponse.json({ vendors: res.rows, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireManager();
    const body = await req.json();
    const parsed = createVendorSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid vendor payload.");
    }
    const res = await registerAndApproveVendor(db, {
      ...parsed.data,
      adminAccountId: session.accountId,
      correlationId,
    });
    return NextResponse.json({ ...res, correlationId }, { status: 201 });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
