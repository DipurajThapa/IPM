import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAnyRole } from "@/lib/session-guard";
import { loadOwnerFlats } from "@/lib/flats";
import { acceptOffer, decideAsOwner } from "@/lib/owner-decisions";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("accept_offer"), agreementId: z.string().uuid(), fullName: z.string().trim().min(2, "Type your full name to agree.").max(120) }),
  z.object({
    action: z.literal("decide"),
    target: z.enum(["quote", "application", "listing", "renewal", "tenant", "tenant_bill"]),
    id: z.string().uuid(),
    decision: z.enum(["approved", "declined"]),
    note: z.string().max(500).optional(),
    version: z.number().int().optional(),
  }),
]);

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireAnyRole(["owner", "owner_rep"]);
    return NextResponse.json({ flats: await loadOwnerFlats(db, session), correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireAnyRole(["owner", "owner_rep"]);
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Check the form and try again.");
    const actor = { accountId: session.accountId, personId: session.personId, correlationId };
    if (parsed.data.action === "accept_offer") await acceptOffer(db, actor, parsed.data);
    else await decideAsOwner(db, actor, parsed.data);
    return NextResponse.json({ ok: true, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
