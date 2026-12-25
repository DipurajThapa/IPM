import { Check } from "lucide-react";

/** One-tap answers: no menu to open and nothing to type. None is required unless the form says so. */
export function Chips({ legend, name, options, value, many = false, className = "" }: {
  legend: string; name: string; options: readonly (string | readonly [string | number, string])[]; value?: string | string[]; many?: boolean; className?: string;
}) {
  const chosen = [value ?? []].flat();
  return (
    <fieldset className={className}>
      <legend className="text-[15px] font-semibold">{legend}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((option) => {
          const [v, label] = typeof option === "string" ? [option, option] : option;
          return (
            <label key={v} className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm has-[:checked]:border-pine has-[:checked]:bg-leaf has-[:checked]:font-semibold has-[:checked]:text-pine has-[:focus-visible]:outline has-[:focus-visible]:outline-2">
              <input type={many ? "checkbox" : "radio"} name={name} value={v} defaultChecked={chosen.includes(String(v))} className="peer sr-only" />
              <Check aria-hidden="true" className="hidden h-4 w-4 peer-checked:block" />
              {label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export const SIZE_CHOICES = [1, 2, 3, 4].map((n) => [n, `${n} BHK`] as const);
export const FURNISHED = [["unfurnished", "Unfurnished"], ["semi_furnished", "Semi-furnished"], ["fully_furnished", "Fully furnished"]] as const;

/** What an owner can tell us about the flat in four taps. */
export const FlatFacts = ({ className = "" }: { className?: string }) => (
  <div className={`grid gap-4 ${className}`}>
    <Chips legend="Size of the flat" name="size" options={["1 BHK", "2 BHK", "3 BHK", "4 BHK"]} />
    <Chips legend="Furnishing" name="furnished" options={FURNISHED.map(([, label]) => label)} />
    <Chips legend="Right now it is" name="state" options={["Empty", "Rented out", "Lived in by family"]} />
    <Chips legend="You live" name="lives" options={["In Kolkata", "Elsewhere in India", "Outside India"]} />
  </div>
);

/** The same answers as one line of the enquiry, where staff already look. */
export function flatFacts(d: FormData): string[] {
  const lines = [["size", ""], ["furnished", ""], ["state", "Now: "], ["lives", "Owner lives: "]] as const;
  return lines.flatMap(([name, before]) => (d.get(name) ? [`${before}${String(d.get(name))}`] : []));
}
