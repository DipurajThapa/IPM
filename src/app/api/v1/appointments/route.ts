import { after, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { requireAdmin } from "@/lib/session-guard";
import { askForOffers } from "@/lib/consent";
import { scheduleAppointment } from "@/lib/rentals";
import { crmIsConnected } from "@/lib/integrations/zoho-crm";
import { syncNewLeads } from "@/lib/outbox-handlers";
import { limitVisitor } from "@/lib/rate-limit";
import { bookVisit } from "@/lib/visits";
import { ApiError, getCorrelationId, jsonError, readJson } from "@/lib/api-helpers";

const phone = z.string().trim().regex(/^\+?[\d\s()-]{7,20}$/, "Enter a phone number with at least 7 digits.").optional();
const publicSchema = z.object({
  listingId: z.string().uuid(),
  fullName: z.string().trim().min(2, "Enter your name.").max(120),
  email: z.string().trim().email("Enter a full email address, such as name@example.com.").optional(),
  phone,
  startAt: z.string().datetime(),
  offers: z.boolean().optional(),
  consentGiven: z.literal(true, { errorMap: () => ({ message: "Tick the box so Ibhan may contact you." }) }),
});
const staffSchema = z.object({
  propertyId: z.string().uuid(),
  appointmentType: z.enum(["viewing", "inspection", "work_order_visit"]).default("viewing"),
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
});

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db } = await requireAdmin();
    const res = await db.query(
      `SELECT a.*, c.name AS complex_name, per.full_name AS party_name, per.phone AS party_phone, per.email AS party_email
       FROM appointments a
       JOIN properties p ON p.id = a.property_id
       JOIN complexes c ON c.id = p.complex_id
       LEFT JOIN persons per ON per.id = a.party_person_id
       ORDER BY a.start_at DESC LIMIT 100`
    );
    return NextResponse.json({ appointments: res.rows, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const body = await readJson(req);
    if (body?.propertyId) return await bookForStaff(body, correlationId);

    const db = await getDb();
    await limitVisitor(db, req, { name: "book-visit", max: 10, minutes: 10 });
    const parsed = publicSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Check the form and try again.");
    }
    const booked = await bookVisit(db, { ...parsed.data, source: "website_tenant", correlationId });
    if (parsed.data.offers) await askForOffers(db, { ...parsed.data, source: "website_tenant", correlationId });
    if (crmIsConnected()) after(() => syncNewLeads(db));
    return NextResponse.json({ ...booked, correlationId }, { status: 201 });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

async function bookForStaff(body: unknown, correlationId: string) {
  const { db } = await requireAdmin();
  const parsed = staffSchema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Check the form and try again.");
  }
  const res = await scheduleAppointment(db, { ...parsed.data, correlationId });
  return NextResponse.json({ ...res, correlationId }, { status: 201 });
}
