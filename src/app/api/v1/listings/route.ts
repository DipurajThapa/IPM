import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { getPublicListings } from "@/lib/rentals";
import { getCorrelationId, jsonError } from "@/lib/api-helpers";

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { searchParams } = new URL(req.url);
    const locality = searchParams.get("locality") || undefined;
    const bhkRaw = searchParams.get("bhk");
    const maxRentRaw = searchParams.get("maxRentInr");

    const bhk = bhkRaw ? Number(bhkRaw) : undefined;
    const maxRentPaise = maxRentRaw ? Number(maxRentRaw) * 100 : undefined;

    const db = await getDb();
    const listings = await getPublicListings(db, {
      locality,
      bhk: Number.isFinite(bhk) ? bhk : undefined,
      maxRentPaise: Number.isFinite(maxRentPaise) ? maxRentPaise : undefined,
    });

    return NextResponse.json({ listings, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
