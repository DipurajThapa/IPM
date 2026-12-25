import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, type DbClient } from "@/db/client";
import { requireAdmin } from "@/lib/session-guard";
import { acceptApplicationAndReserve, rejectApplication, submitApplication } from "@/lib/rentals";
import { limitVisitor } from "@/lib/rate-limit";
import { calendarDay } from "@/lib/dates";
import { detailsDiffer, findPerson } from "@/lib/people";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const submitSchema = z.object({
  action: z.literal("submit").optional(),
  listingId: z.string().uuid(),
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(7).max(20).optional(),
  proposedRentPaise: z.number().int().positive(),
  proposedMoveIn: calendarDay,
  consentGiven: z.literal(true),
});

const decideSchema = z.object({
  action: z.literal("decide"),
  applicationId: z.string().uuid(),
  decision: z.enum(["accept", "reject"]),
  reason: z.string().optional(),
});

/** The person and the application are saved together or not at all. What is saved for a known email never changes from a public form. */
async function apply(tx: DbClient, form: z.output<typeof submitSchema>, correlationId: string) {
  const saved = await findPerson(tx, form.email);
  const changed = saved && (detailsDiffer(saved, form) || Boolean(form.phone && !saved.phone));
  const contactNote = changed ? `They typed the name ${form.fullName}${form.phone ? ` and the phone ${form.phone}` : ""}. This differs from what we have saved. Check it with them.` : null;
  const applicantPersonId = saved?.id ?? (
    await tx.query<{ id: string }>(`INSERT INTO persons (full_name, email, phone) VALUES ($1, $2, $3) RETURNING id`, [form.fullName, form.email, form.phone ?? null])
  ).rows[0].id;
  const { listingId, proposedRentPaise, proposedMoveIn } = form;
  const res = await submitApplication(tx, { listingId, applicantPersonId, proposedRentPaise, proposedMoveIn, contactNote, consentGiven: true, correlationId });
  return { ...res, applicantPersonId };
}

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db } = await requireAdmin();
    const res = await db.query(
      `SELECT a.*, per.full_name AS applicant_name, per.email AS applicant_email,
              l.headline AS listing_headline, c.name AS complex_name
       FROM applications a
       JOIN persons per ON per.id = a.applicant_person_id
       JOIN listings l ON l.id = a.listing_id
       JOIN properties p ON p.id = a.property_id
       JOIN complexes c ON c.id = p.complex_id
       ORDER BY a.created_at DESC LIMIT 100`
    );
    return NextResponse.json({ applications: res.rows, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const body = await req.json();

    if (body?.action === "decide") {
      const { db, session } = await requireAdmin();
      const parsed = decideSchema.safeParse(body);
      if (!parsed.success) {
        throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid decision payload.");
      }
      if (parsed.data.decision === "accept") {
        await acceptApplicationAndReserve(db, {
          applicationId: parsed.data.applicationId,
          decidedByAccountId: session.accountId,
          correlationId,
        });
      } else {
        await rejectApplication(db, {
          applicationId: parsed.data.applicationId,
          reason: parsed.data.reason,
          decidedByAccountId: session.accountId,
          correlationId,
        });
      }
      return NextResponse.json({ ok: true, correlationId });
    }

    const parsed = submitSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid application input.");
    }

    const db = await getDb();
    await limitVisitor(db, req, { name: "apply", max: 10, minutes: 10 });
    const res = await db.transaction((tx) => apply(tx, parsed.data, correlationId));
    return NextResponse.json({ ...res, correlationId }, { status: 201 });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
