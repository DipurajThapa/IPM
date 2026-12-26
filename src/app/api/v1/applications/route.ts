import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, type DbClient } from "@/db/client";
import { requireAdmin } from "@/lib/session-guard";
import { acceptApplicationAndReserve, rejectApplication, submitApplication } from "@/lib/rentals";
import { askForOffers } from "@/lib/consent";
import { createVaultAdapterFromEnv, uploadPrivateDocument, isWhatItSays } from "@/lib/vault";
import { limitVisitor } from "@/lib/rate-limit";
import { calendarDay } from "@/lib/dates";
import { detailsDiffer, findPerson } from "@/lib/people";
import { ApiError, getCorrelationId, jsonError, readJson } from "@/lib/api-helpers";

const MAX_PAPER_CHARS = 7_000_000;
/** The first bytes each kind of file starts with, so a renamed file is not taken as a paper. */

const submitSchema = z.object({
  action: z.literal("submit").optional(),
  listingId: z.string().uuid(),
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(7).max(20).optional(),
  proposedRentPaise: z.number().int().positive(),
  proposedMoveIn: calendarDay,
  consentGiven: z.literal(true),
  offers: z.boolean().optional(),
  papers: z.array(z.object({ filename: z.string().min(1).max(200), mimeType: z.enum(["image/jpeg", "image/png", "application/pdf"], { errorMap: () => ({ message: "Add each paper as a photo or a PDF." }) }), contentBase64: z.string().min(1).max(MAX_PAPER_CHARS, "Each paper has to be under 5 MB.") })).max(3, "Add up to three papers.").default([]),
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
  const contactNote = changed ? `They typed the name ${form.fullName}${form.phone ? ` and the phone ${form.phone}` : ""}. This differs from what we have saved. Check it with them, and send any login link to the saved number only.` : null;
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
    const body = await readJson(req, 24_000_000);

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
    const papers = parsed.data.papers.map((p) => ({ ...p, bytes: Buffer.from(p.contentBase64, "base64") }));
    if (papers.some((p) => !isWhatItSays(p.mimeType, p.bytes))) throw new ApiError(422, "VALIDATION_ERROR", "Add each paper as a photo or a PDF.");
    const res = await db.transaction((tx) => apply(tx, parsed.data, correlationId));
    try {
      for (const p of papers) {
        await uploadPrivateDocument(db, createVaultAdapterFromEnv(), {
          classification: "verification_evidence", ownerEntityType: "application", ownerEntityId: res.applicationId,
          originalFilename: p.filename, mimeType: p.mimeType, bytes: p.bytes, uploadedByAccountId: null, correlationId,
        });
      }
    } catch (err) {
      // Without its papers this application is not complete, so it must not stop the person sending it again.
      await db.query(`UPDATE applications SET status = 'withdrawn', updated_at = NOW() WHERE id = $1`, [res.applicationId]);
      throw err;
    }
    if (parsed.data.offers) await askForOffers(db, { fullName: parsed.data.fullName, email: parsed.data.email, phone: parsed.data.phone, source: "website_tenant", correlationId });
    return NextResponse.json({ ...res, correlationId }, { status: 201 });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
