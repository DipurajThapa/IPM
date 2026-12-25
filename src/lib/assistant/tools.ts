import crypto from "crypto";
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { AMENITY_KEYS } from "@/config/amenities";
import type { DbClient } from "@/db/client";
import { findFlats, flatFacts, toCard, type FlatCard } from "@/lib/assistant/flats";
import { DOMAIN_ERRORS } from "@/lib/domain-errors";
import { recordInterest, type LeadIntent } from "@/lib/leads";
import { getPublicListingBySlug } from "@/lib/rentals";
import { needsSchema, type RenterNeeds } from "@/lib/renter-needs";
import { bookVisit, freeVisitTimes, type VisitView } from "@/lib/visits";

/** What the tools did, for the page. The private visit link goes here and never to the model. */
export interface Outcome { flats: FlatCard[]; visit: { visit: VisitView; manageToken: string } | null; saved: boolean; needs: RenterNeeds }
export interface ToolContext { db: DbClient; correlationId: string; outcome: Outcome }

const slug = z.string().min(1).max(200);
const contact = {
  full_name: z.string().trim().min(2).max(120),
  phone: z.string().trim().regex(/^\+?[\d\s()-]{7,20}$/).optional(),
  email: z.string().trim().email().max(200).optional(),
};
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const needs = needsSchema.partial();

const INDIA = "Asia/Kolkata";
const dateIn = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: INDIA });
const timeIn = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: INDIA });
const hash = (s: string) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 32);

async function liveFlat(db: DbClient, wanted: string) {
  const flat = await getPublicListingBySlug(db, wanted);
  if (!flat) throw new Error("LISTING_NOT_AVAILABLE");
  return flat;
}

async function searchFlats(input: unknown, { db, outcome }: ToolContext) {
  const { free_by, ...wanted } = needs.extend({ free_by: day.optional() }).parse(input);
  outcome.needs = { ...outcome.needs, ...wanted };
  const found = await findFlats(db, wanted, free_by);
  outcome.flats = found.flats.map((f) => toCard(f, found.exact));
  return { all_match: found.exact, note: found.exact ? "These match." : found.flats.length ? "Nothing matches. These are the nearest. Say how they differ." : "No flat is free now.", flats: found.flats.map(flatFacts) };
}

async function flatDetails(input: unknown, { db, outcome }: ToolContext) {
  const flat = await liveFlat(db, z.object({ slug }).parse(input).slug);
  outcome.flats = [toCard(flat, true)];
  return flatFacts(flat);
}

async function freeTimes(input: unknown, { db }: ToolContext) {
  const days: Record<string, string[]> = {};
  for (const t of await freeVisitTimes(db, z.object({ slug }).parse(input).slug)) (days[dateIn(t)] ??= []).push(timeIn(t));
  return { time_zone: "India", free: days };
}

async function book(input: unknown, ctx: ToolContext) {
  const i = z.object({ slug, date: day, time: z.string().regex(/^\d{2}:\d{2}$/), ...contact, agreed: z.literal(true) }).parse(input);
  if (ctx.outcome.visit) return { booked: false, reason: "One visit was already booked in this message." };
  const flat = await liveFlat(ctx.db, i.slug);
  const booked = await bookVisit(ctx.db, {
    listingId: flat.listing_id, startAt: new Date(`${i.date}T${i.time}:00+05:30`).toISOString(), fullName: i.full_name, phone: i.phone, email: i.email,
    source: "website_assistant", consentGiven: i.agreed, correlationId: ctx.correlationId,
  });
  ctx.outcome.visit = { visit: booked.visit, manageToken: booked.manageToken };
  ctx.outcome.saved = true;
  return { booked: true, flat: booked.visit.title, date: i.date, time: i.time, note: "The page shows them a private link to move or cancel." };
}

async function saveEnquiry(input: unknown, ctx: ToolContext) {
  const i = needs.extend({ ...contact, notes: z.string().max(800).optional(), agreed: z.literal(true) }).parse(input);
  const { full_name, phone, email, notes } = i;
  const wanted = needs.parse(i);
  return keep(ctx, { intent: "tenant_enquiry", fullName: full_name, phone, email, notes, needs: { ...ctx.outcome.needs, ...wanted } });
}

const INTENT = { renter: "tenant_enquiry", owner: "owner_management", other: "general" } as const;

async function handToPerson(input: unknown, ctx: ToolContext) {
  const i = z.object({ ...contact, about: z.enum(["renter", "owner", "other"]), question: z.string().min(3).max(800), agreed: z.literal(true) }).parse(input);
  return keep(ctx, { intent: INTENT[i.about], fullName: i.full_name, phone: i.phone, email: i.email, notes: `Asked the assistant: ${i.question}` });
}

interface Keep { intent: LeadIntent; fullName: string; phone?: string; email?: string; notes?: string; needs?: RenterNeeds }
async function keep(ctx: ToolContext, i: Keep) {
  const key = `assistant:${hash([ctx.correlationId, i.phone, i.email, i.intent, i.notes].join("|"))}`;
  await recordInterest(ctx.db, { ...i, consentGiven: true, idempotencyKey: key, source: "website_assistant", correlationId: ctx.correlationId });
  ctx.outcome.saved = true;
  return { saved: true, next: "A person from Ibhan will call during office hours." };
}

const RUN: Record<string, (input: unknown, ctx: ToolContext) => Promise<unknown>> = {
  search_flats: searchFlats, flat_details: flatDetails, free_visit_times: freeTimes, book_visit: book, save_enquiry: saveEnquiry, hand_to_person: handToPerson,
};

/** Runs one tool. A refusal goes back to the model as plain words, never as an internal error. */
export async function runTool(name: string, input: unknown, ctx: ToolContext): Promise<{ text: string; failed: boolean }> {
  try {
    if (!RUN[name]) return { text: "There is no such tool.", failed: true };
    return { text: JSON.stringify(await RUN[name](input, ctx)), failed: false };
  } catch (err) {
    if (err instanceof z.ZodError) return { text: `Check these details with the visitor: ${err.issues.map((x) => `${x.path.join(".")} ${x.message}`).join("; ")}`, failed: true };
    const known = err instanceof Error ? DOMAIN_ERRORS[err.message] : undefined;
    return { text: known?.[1] ?? "That did not work. Offer to have a person call them.", failed: true };
  }
}

const str = (description: string) => ({ type: "string", description });
const NEEDS = {
  bhk: { type: "integer", description: "Bedrooms, 1 to 6" },
  maxRentInr: { type: "integer", description: "Highest rent a month in rupees" },
  moveIn: str("When they want to move in, in their words"),
  place: str("Complex or area"),
  furnishing: { type: "string", enum: ["unfurnished", "semi_furnished", "fully_furnished"] },
  amenities: { type: "array", items: { type: "string", enum: [...AMENITY_KEYS] } },
};
const WHO = { full_name: str("Their full name"), phone: str("Phone or WhatsApp number"), email: str("Email") };
const AGREED = { type: "boolean", description: "True only after they said yes to Ibhan keeping their details and contacting them" };
const tool = (name: string, description: string, properties: Record<string, unknown>, required: string[] = []): Anthropic.Tool => ({ name, description, input_schema: { type: "object", properties, required, additionalProperties: false } });

export const TOOLS: Anthropic.Tool[] = [
  tool("search_flats", "Flats on the Ibhan site right now. Call it before you say anything about which flats are free, their rent or what they have.", { ...NEEDS, free_by: str("Date they need it by, YYYY-MM-DD") }),
  tool("flat_details", "Everything the site says about one flat.", { slug: str("The flat's slug from search_flats") }, ["slug"]),
  tool("free_visit_times", "Free visit hours for one flat in the next two weeks, by date.", { slug: str("The flat's slug") }, ["slug"]),
  tool("book_visit", "Books a visit. Call it only after they chose the flat, day and hour and gave a name and a phone or email.", { slug: str("The flat's slug"), date: str("YYYY-MM-DD"), time: str("HH:MM, 24 hour, India"), ...WHO, agreed: AGREED }, ["slug", "date", "time", "full_name", "agreed"]),
  tool("save_enquiry", "Saves what a renter needs so Ibhan can call when a flat comes up. Needs a name and a phone or email.", { ...WHO, ...NEEDS, notes: str("Anything else they said that helps"), agreed: AGREED }, ["full_name", "agreed"]),
  tool("hand_to_person", "Passes a question to the property manager. Use it for owners who want a flat managed, and for anything you cannot answer from the facts or tools.", { ...WHO, about: { type: "string", enum: ["renter", "owner", "other"] }, question: str("What they want to know or need"), agreed: AGREED }, ["full_name", "about", "question", "agreed"]),
];
