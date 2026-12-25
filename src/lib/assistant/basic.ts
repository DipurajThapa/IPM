import { COMPLEXES } from "@/config/site";
import { OWNER_FAQS, RENTER_FAQS } from "@/content/faqs";
import { PASS_ON, type ChatMessage } from "@/lib/assistant/claude";
import { complexIn, findFlats, toCard } from "@/lib/assistant/flats";
import type { ToolContext } from "@/lib/assistant/tools";
import type { RenterNeeds } from "@/lib/renter-needs";

const SCALE: Record<string, number> = { k: 1000, thousand: 1000, lakh: 100_000, lac: 100_000 };
const LOWEST_RENT = 3000;
const HIGHEST_RENT = 1_000_000;
/** Nine digits or more, with or without spaces. Never a rent. */
const PHONE = /\+?\d(?:[ -]?\d){8,}/g;

/** Size, budget and complex from everyday words. The latest message wins. */
export function readNeeds(messages: string[]): RenterNeeds {
  const needs: RenterNeeds = {};
  for (const message of messages) {
    const m = message.replace(PHONE, " ");
    const bhk = /\b([1-6])\s*-?\s*(?:bhk|bed)/i.exec(m);
    if (bhk) needs.bhk = Number(bhk[1]);
    for (const [, digits, unit] of m.matchAll(/(?<![\d+])(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|lakh|lac)?\b/gi)) {
      const amount = Math.round(Number(digits.replaceAll(",", "")) * (SCALE[unit?.toLowerCase()] ?? 1));
      if (amount >= LOWEST_RENT && amount <= HIGHEST_RENT) needs.maxRentInr = amount;
    }
    const place = complexIn(m);
    if (place) needs.place = place;
    if (/un-?furnished/i.test(m)) needs.furnishing = "unfurnished";
    else if (/semi/i.test(m)) needs.furnishing = "semi_furnished";
    else if (/furnished/i.test(m)) needs.furnishing = "fully_furnished";
  }
  return needs;
}

/** Words that point at one of our own answers. */
export const TOPICS: [RegExp, string][] = [
  [/before.*pay|token money|advance|scam|fake/i, "Can I see the flat before I pay anything?"],
  [/(which|what).*(paper|document)|id proof|police (form|verif)/i, "Which papers will I need?"],
  [/(who|where|how).*pay.*rent/i, "Who do I pay the rent to?"],
  [/stops? paying|not paying|evict|will not leave|won't leave/i, "What if a tenant stops paying or will not leave?"],
  [/abroad|overseas|\bnri\b|another country/i, "I am an NRI. Can you manage my flat while I am abroad?"],
  [/(choose|pick|select|approve).*tenant/i, "Who chooses the tenant?"],
  [/rent.*(through|via) (you|ibhan)|(you|ibhan).*(collect|hold|keep).*rent/i, "Does the rent pass through Ibhan?"],
  [/(need|require).*(to start|from me)|how.*(start|begin)/i, "What do you need to start managing my flat?"],
  [/(your|ibhan|management|service).*(fee|charge|cost|commission)|(what|how much).*(fee|charge|commission|you cost)/i, "How much does property management cost?"],
  [/(something|tap|fan|ac|pipe).*(break|broke|leak)|who.*(repair|fix)/i, "Who do I call when something breaks?"],
];

const answerTo = (words: string) => {
  const question = TOPICS.find(([hint]) => hint.test(words))?.[1];
  return [...OWNER_FAQS, ...RENTER_FAQS].find((f) => f.q === question);
};

/** Works without any AI service: flat search and our own written answers. It hands over everything else. */
export async function askBasic(chat: ChatMessage[], ctx: ToolContext): Promise<{ reply: string; passOn: boolean }> {
  const said = chat.filter((m) => m.role === "user").map((m) => m.text);
  const last = said.at(-1) ?? "";
  const now = readNeeds([last]);
  ctx.outcome.needs = readNeeds(said);

  // Nothing is saved from the chat text itself: a call back needs the tick box on the form.
  if (new RegExp(PHONE.source).test(last)) return { reply: "I have not saved your number yet. Fill in the form below, tick the box and Ibhan will call you.", passOn: true };
  if (/who (owns|is the owner)|owner('s)? (name|number|phone|contact)/i.test(last)) return { reply: "We do not share an owner's details. Ibhan shows the flat and answers for the owner.", passOn: false };
  if (/(book|arrange|schedule).*visit/i.test(last) && Object.keys(now).length === 0) return { reply: "Open a flat on our Rentals page and pick a free time under Book a visit.", passOn: false };
  const faq = Object.keys(now).length === 0 ? answerTo(last) : undefined;
  if (faq) return { reply: faq.a, passOn: false };
  if (/\b(my|our) (flat|apartment|property|house)|i own|\bowner\b|manage/i.test(last)) {
    return { reply: "Ibhan can find a tenant, follow up the rent, visit the flat and get repairs done. Leave your number and we will call you about yours.", passOn: true };
  }
  if (Object.keys(now).length === 0 && !/flat|rent|visit|available|free|apartment|home|house|budget/i.test(last)) return { reply: PASS_ON, passOn: true };

  const found = await findFlats(ctx.db, ctx.outcome.needs);
  ctx.outcome.flats = found.flats.map((f) => toCard(f, found.exact));
  if (found.flats.length === 0) return { reply: "No flat is free at the moment. Leave your number and we will call you when one comes up.", passOn: true };
  if (!found.exact) return { reply: "No flat matches all of that today. These are the nearest ones. Leave your number and we will call you when a closer match comes up.", passOn: true };
  const ask = !ctx.outcome.needs.bhk || !ctx.outcome.needs.maxRentInr ? ` Tell me the size, the most rent you want to pay, or a complex such as ${COMPLEXES[0]}, and I will narrow it down.` : "";
  return { reply: `These are on our site now. Open one to pick a free visit time.${ask}`, passOn: false };
}
