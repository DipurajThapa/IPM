import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, requireManager } from "@/lib/session-guard";
import { createPersonAndInvitation } from "@/lib/auth";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const inviteSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().optional(),
  role: z.enum(["applicant", "owner", "owner_rep", "tenant", "vendor_manager", "technician", "admin"]),
  scopeType: z.enum(["global", "organisation", "property", "tenancy", "work_order"]),
  scopeId: z.string().uuid().optional().nullable(),
});

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireAdmin();
    const body = await req.json();
    const parsed = inviteSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid invitation input.");
    }

    if (["admin", "vendor_manager", "technician"].includes(parsed.data.role)) await requireManager();

    const res = await createPersonAndInvitation(db, {
      ...parsed.data,
      createdByAccountId: session.accountId,
      correlationId,
    });

    return NextResponse.json({ ...res, correlationId }, { status: 201 });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
