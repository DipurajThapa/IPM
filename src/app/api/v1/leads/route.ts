import { cookies } from "next/headers";
import { after, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { hasScopedAccess, resolveSession } from "@/lib/auth";
import { askForOffers } from "@/lib/consent";
import { recordInterest, submitEnquiry } from "@/lib/leads";
import { crmIsConnected } from "@/lib/integrations/zoho-crm";
import { syncNewLeads } from "@/lib/outbox-handlers";
import { limitVisitor } from "@/lib/rate-limit";
import { needsSchema } from "@/lib/renter-needs";
import { ApiError, getCorrelationId, jsonError, readJson } from "@/lib/api-helpers";

const createLeadSchema = z.object({
  idempotencyKey: z.string().min(8).max(128),
  source: z.enum(["website_owner", "website_tenant", "website_vendor", "website_contact", "website_assistant", "manual"]),
  intent: z.enum(["owner_management", "rent_out", "tenant_enquiry", "vendor_empanelment", "general"]),
  fullName: z.string().trim().min(2, "Enter your name.").max(120),
  email: z.string().trim().email("Enter a full email address, such as name@example.com.").optional().nullable(),
  phone: z.string().trim().regex(/^\+?[\d\s()-]{7,20}$/, "Enter a phone number with at least 7 digits.").refine((v) => v.replace(/\D/g, "").length >= 7, "Enter a phone number with at least 7 digits.").optional().nullable(),
  locality: z.string().max(120).optional().nullable(),
  propertySummary: z.string().max(500).optional().nullable(),
  notes: z.string().max(1000, "Shorten your message and send it again.").optional().nullable(),
  needs: needsSchema.optional(),
  offers: z.boolean().optional(),
  consentGiven: z.literal(true, { errorMap: () => ({ message: "Tick the box so Ibhan may contact you." }) }),
});

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const body = await readJson(req);
    const parsed = createLeadSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid enquiry input.");
    }
    if (!parsed.data.email && !parsed.data.phone) {
      throw new ApiError(422, "VALIDATION_ERROR", "Please provide an email address or phone number.");
    }

    const db = await getDb();
    await limitVisitor(db, req, { name: "enquiry", max: 20, minutes: 10 });
    // Only staff may mark an enquiry as one they wrote down themselves.
    if (parsed.data.source === "manual") {
      const session = await resolveSession(db, (await cookies()).get("ipm_session")?.value);
      if (!session || !(await hasScopedAccess(db, session.accountId, ["admin"]))) throw new ApiError(403, "FORBIDDEN", "Sign in as staff to add an enquiry by hand.");
    }
    const input = { ...parsed.data, correlationId };
    await (input.intent === "tenant_enquiry" ? recordInterest(db, input) : submitEnquiry(db, input));
    if (input.offers && input.intent === "tenant_enquiry") await askForOffers(db, input);
    if (crmIsConnected()) after(() => syncNewLeads(db));

    // The same answer for a new and a known contact, so nobody can use this form to find out who has written to Ibhan.
    return NextResponse.json({ received: true, correlationId }, { status: 201 });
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
      `SELECT id, source, intent, full_name, email, phone, locality, property_summary, notes, status,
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
