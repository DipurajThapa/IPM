import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

export async function GET(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const correlationId = getCorrelationId(req);
  try {
    const { slug } = await context.params;
    const db = await getDb();
    const res = await db.query(
      `SELECT listing_id, public_slug, headline, description, monthly_rent_paise,
              security_deposit_paise, available_from, complex_name, locality, city,
              bhk, carpet_area_sqft, furnishing
       FROM listing_public_view
       WHERE public_slug = $1 LIMIT 1`,
      [slug]
    );
    if (!res.rows[0]) {
      throw new ApiError(404, "NOT_FOUND", "Listing not found or unavailable.");
    }
    return NextResponse.json({ listing: res.rows[0], correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
