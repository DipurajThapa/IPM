import { AMENITIES } from "@/config/amenities";
import { COMPLEXES } from "@/config/site";

export type RentalQuery = { bhk?: string; maxRentInr?: string; furnishing?: string; complex?: string; freeBy?: string; sort?: string; has?: string | string[] };

const SELECT_CLASS = "mt-1 block min-h-[46px] w-full rounded-md border border-line bg-white px-3.5 text-base font-normal text-ink";

function Choice({ label, name, value = "", options }: { label: string; name: keyof RentalQuery; value?: string; options: [string | number, string][] }) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <select name={name} defaultValue={value} className={SELECT_CLASS}>{options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}</select>
    </label>
  );
}

/** A plain GET form, so every search has its own link that can be shared. */
export function RentalSearch({ values = {}, full = false, quiet = false }: { values?: RentalQuery; full?: boolean; quiet?: boolean }) {
  const has = [values.has ?? []].flat();
  const more = Boolean(values.complex || values.freeBy || values.sort || has.length);
  return (
    <form action="/rentals">
      <div className="grid grid-cols-2 items-end gap-3 sm:gap-4 lg:grid-cols-[1fr_1fr_1fr_auto]">
        <Choice label="Size" name="bhk" value={values.bhk} options={[["", "Any size"], ...[1, 2, 3, 4, 5].map((n): [number, string] => [n, `${n} BHK`])]} />
        <Choice label="Rent up to" name="maxRentInr" value={values.maxRentInr} options={[["", "Any rent"], ...[15000, 20000, 25000, 30000, 40000].map((n): [number, string] => [n, `₹${n.toLocaleString("en-IN")} a month`])]} />
        <Choice label="Furnishing" name="furnishing" value={values.furnishing} options={[["", "Any furnishing"], ["unfurnished", "Unfurnished"], ["semi_furnished", "Semi-furnished"], ["fully_furnished", "Fully furnished"]]} />
        <button type="submit" className={`min-h-[46px] rounded-full px-8 text-base font-semibold ${quiet ? "border border-ink/30 hover:border-ink" : "bg-ink text-white hover:bg-black"}`}>See flats</button>
      </div>
      {full ? (
        <details open={more} className="mt-4">
          <summary className="flex min-h-[44px] w-fit cursor-pointer items-center font-semibold underline underline-offset-4">More choices</summary>
          <div className="mt-2 grid gap-4 sm:grid-cols-3">
            <Choice label="Complex" name="complex" value={values.complex} options={[["", "Any complex"], ...COMPLEXES.map((c): [string, string] => [c, c])]} />
            <label className="block text-[15px] font-semibold">Free by<input type="date" name="freeBy" defaultValue={values.freeBy} className={SELECT_CLASS} /></label>
            <Choice label="Show first" name="sort" value={values.sort} options={[["", "Free soonest"], ["rent", "Lowest rent"]]} />
          </div>
          <fieldset className="mt-4">
            <legend className="text-[15px] font-semibold">Must have</legend>
            <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3 lg:grid-cols-5">
              {Object.entries(AMENITIES).map(([key, name]) => (
                <label key={key} className="flex min-h-[44px] items-center gap-2.5"><input type="checkbox" name="has" value={key} defaultChecked={has.includes(key)} className="h-5 w-5 shrink-0 accent-brass" />{name}</label>
              ))}
            </div>
          </fieldset>
        </details>
      ) : null}
    </form>
  );
}
