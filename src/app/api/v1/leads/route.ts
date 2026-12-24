import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { hasScopedAccess, resolveSession } from "@/lib/auth";
import { submitEnquiry } from "@/lib/leads";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const createLeadSchema = z.object({
  idempotencyKey: z.string().min(8).max(128),
  source: z.enum(["website_owner", "website_tenant", "website_vendor", "website_contact", "manual"]),
  intent: z.enum(["owner_management", "rent_out", "tenant_enquiry", "vendor_empanelment", "general"]),
  fullName: z.string().min(2).max(120),
  email: z.string().email().optional().nullable(),
  phone: z.string().min(7).max(20).optional().nullable(),
  locality: z.string().max(120).optional().nullable(),
  propertySummary: z.string().max(500).optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
  consentGiven: z.literal(true),
});

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const body = await req.json();
    const parsed = createLeadSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid enquiry input.");
    }
    if (!parsed.data.email && !parsed.data.phone) {
      throw new ApiError(422, "VALIDATION_ERROR", "Please provide an email address or phone number.");
    }

    const db = await getDb();
    const res = await submitEnquiry(db, {
      ...parsed.data,
      correlationId,
    });

    return NextResponse.json(
      {
        leadId: res.leadId,
        deduplicated: res.deduplicated,
        correlationId,
      },
      { status: res.deduplicated ? 200 : 201 }
    );
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const cookieStore = await cookies();
    const db = await getDb();
    const session = await resolveSession(db, cookieStore.get("ipm_session")?.value);
    if (!session) throw new ApiError(401, "UNAUTHORIZED", "Authentication required.");
    const isAdmin = await hasScopedAccess(db, session.accountId, ["admin"]);
    if (!isAdmin) throw new ApiError(403, "FORBIDDEN", "Admin access required.");

    const leads = await db.query(
      `SELECT id, source, intent, full_name, email, phone, locality, status,
              crm_sync_status, duplicate_of_lead_id, version, created_at
       FROM leads
       ORDER BY created_at DESC
       LIMIT 100`
    );

    return NextResponse.json({ leads: leads.rows, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
