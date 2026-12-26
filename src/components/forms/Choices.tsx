import { ELSEWHERE, ownerQuestions, NEEDS, type Answers } from "@/components/forms/rules";
import { Field, Pick } from "@/components/kit/ui";
import { COMPLEXES } from "@/config/site";

type Option = string | readonly [string | number, string];

/** A closed list. `blank` shows while nothing is chosen; pass "" for a list that starts on its first answer. A full row on phones, so no answer is cut off. */
export function Choose({ label, name, options, value = "", blank = "Choose", className = "col-span-2 sm:col-span-1" }: {
  label: string; name: string; options: readonly Option[]; value?: string; blank?: string; className?: string;
}) {
  const list = options.map((o) => (typeof o === "string" ? ([o, o] as const) : o));
  return <Pick label={label} name={name} defaultValue={value} className={className} options={blank ? [["", blank] as const, ...list] : list} />;
}

export const SIZE_CHOICES = [1, 2, 3, 4].map((n) => [n, `${n} BHK`] as const);
export const FURNISHED = [["unfurnished", "Unfurnished"], ["semi_furnished", "Semi-furnished"], ["fully_furnished", "Fully furnished"]] as const;
const RENTS = ["Under ₹15,000", "₹15,000 to ₹20,000", "₹20,000 to ₹25,000", "₹25,000 to ₹30,000", "Above ₹30,000"];

/** When to ring, so the first call is the one that gets through. */
export const CallTime = ({ abroad, className }: { abroad?: boolean; className?: string }) => (
  <Choose label={abroad ? "Best time to call, India time" : "Best time to call"} name="callTime" options={["Morning", "Afternoon", "Evening"]} blank="Any time" className={className} />
);

/** What an owner can tell us about the flat. All of it is optional, and it follows what they have answered. */
export function OwnerQuestions({ answers, askNeed }: { answers: Answers; askNeed?: boolean }) {
  const ask = ownerQuestions(answers);
  return (
    <>
      {askNeed ? <Choose label="How can we help?" name="need" options={NEEDS} blank="" /> : null}
      <Choose label="Where is the flat?" name="complex" options={[...COMPLEXES, ELSEWHERE]} />
      {ask.building ? <Field label="Which building or street?" name="building" maxLength={80} className="col-span-full" /> : null}
      <Choose label="Size of the flat" name="size" options={["1 BHK", "2 BHK", "3 BHK", "4 BHK"]} />
      {ask.furnishing ? <Choose label="Furnishing" name="furnished" options={FURNISHED.map(([, label]) => label)} /> : null}
      {ask.state ? <Choose label="Right now it is" name="state" options={["Empty", "Rented out", "Lived in by family"]} /> : null}
      {ask.freeFrom ? <Choose label="When will it be free?" name="freeFrom" options={["Within a month", "In 1 to 3 months", "Later"]} blank="Not sure" /> : null}
      {ask.hopes ? <Choose key="hopes" label="Rent you hope for" name="hopes" options={RENTS} blank="Not sure" /> : null}
      {ask.rentNow ? <Choose key="now" label="Rent paid now" name="rentNow" options={RENTS} blank="Not sure" /> : null}
      <Choose label="You live" name="lives" options={["In Kolkata", "Elsewhere in India", "Outside India"]} />
      {ask.keys ? <Choose label="Key with someone in Kolkata?" name="keys" options={["Yes", "No"]} /> : null}
      <CallTime abroad={answers.lives === "Outside India"} />
    </>
  );
}

/** The same answers as one line of the enquiry, where staff already look. */
export function flatFacts(d: FormData): string[] {
  const lines = [["size", ""], ["furnished", ""], ["state", "Now: "], ["freeFrom", "Free: "], ["hopes", "Hopes for: "], ["rentNow", "Rent now: "], ["lives", "Owner lives: "], ["keys", "Key in Kolkata: "], ["callTime", "Call in the: "]] as const;
  return lines.flatMap(([name, before]) => (d.get(name) ? [`${before}${String(d.get(name))}`] : []));
}

/** The building they typed, or the community they chose. */
export const flatPlace = (d: FormData) => String(d.get("building") || d.get("complex") || "").trim();
