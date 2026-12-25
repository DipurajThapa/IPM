import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { getPublicListingBySlug } from "@/lib/rentals";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

export async function GET(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const correlationId = getCorrelationId(req);
  try {
    const { slug } = await context.params;
    const db = await getDb();
    const listing = await getPublicListingBySlug(db, slug);
    if (!listing) {
      throw new ApiError(404, "NOT_FOUND", "Listing not found or unavailable.");
    }
    return NextResponse.json({ listing, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
