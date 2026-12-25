import type { DbClient } from "@/db/client";

interface Private { unit: string | null; complexName: string; ownerNames: string[] }

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const PHONE = /(?<!\d)(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/;
const NAMED_UNIT = /\b(?:flat|unit|apartment|apt|house|door)\.?\s*(?:no\.?|number|#)\s*[a-z]?[\s-]?\d/i;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** "A-402" also matches "A 402" and "a402". Short plain numbers are left out, because "2" is in every "2 BHK". */
function unitPattern(unit: string): RegExp | null {
  const parts = unit.match(/[a-z]+|\d+/gi) ?? [];
  // "7B" is short but cannot be anything else; a short plain number could be.
  if (!/\d/.test(unit) || parts.join("").length < (/[a-z]/i.test(unit) ? 2 : 3)) return null;
  return new RegExp(`(?<![a-z0-9])${parts.map(escape).join("[\\s/-]*")}(?![a-z0-9])`, "i");
}

/** "Flat 12", "flat no. A" or "#7" gives this unit away however short its number is. "Flat 2 BHK" does not. */
function namedAs(unit: string): RegExp | null {
  const parts = unit.match(/[a-z]+|\d+/gi);
  if (!parts) return null;
  const number = parts.map(escape).join("[\\s/-]*");
  // A unit that is only a letter must match its case, or "flat a short walk away" would be refused.
  return new RegExp(`(?:\\b(?:[Ff]lat|FLAT|[Uu]nit|UNIT|[Aa]partment|[Aa]pt|[Hh]ouse|[Dd]oor|[Nn]o\\.?|[Nn]umber)[\\s:.#-]*(?:(?:[Nn]o\\.?|[Nn]umber)[\\s:.#-]*)?|#\\s*)${number}(?![A-Za-z0-9])(?!\\s*(?:[Bb][Hh][Kk]|bed|bath|room|balcon|min|km|choice))`, /\d/.test(unit) ? "i" : "");
}

export function findPrivateDetail(text: string, about: Private): string | null {
  const body = text.replaceAll(new RegExp(escape(about.complexName), "gi"), " ");
  if (NAMED_UNIT.test(body) || (about.unit && (unitPattern(about.unit)?.test(body) || namedAs(about.unit)?.test(body)))) return "UNIT_NUMBER_IN_TEXT";
  if (EMAIL.test(body) || PHONE.test(body)) return "CONTACT_IN_TEXT";
  const lower = body.toLowerCase();
  if (about.ownerNames.some((n) => n.trim().includes(" ") && lower.includes(n.trim().toLowerCase()))) return "OWNER_NAME_IN_TEXT";
  return null;
}

/** Stops a listing that would tell the public which unit it is or who owns it. */
export async function requireNoPrivateDetail(db: DbClient, propertyId: string, texts: string[]): Promise<void> {
  const res = await db.query<{ unit: string | null; complex_name: string; owners: string[] }>(
    `SELECT p.private_unit_ref AS unit, c.name AS complex_name,
            ARRAY(SELECT per.full_name FROM ownerships o JOIN persons per ON per.id = o.person_id WHERE o.property_id = p.id) AS owners
     FROM properties p JOIN complexes c ON c.id = p.complex_id WHERE p.id = $1`,
    [propertyId]
  );
  const flat = res.rows[0];
  if (!flat) throw new Error("FLAT_REQUIRED");
  const found = findPrivateDetail(texts.join("\n"), { unit: flat.unit, complexName: flat.complex_name, ownerNames: flat.owners });
  if (found) throw new Error(found);
}
