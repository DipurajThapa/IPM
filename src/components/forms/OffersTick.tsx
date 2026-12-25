import { OFFERS_WORDING } from "@/config/consent";

/** Never ticked for the person. Saying no changes nothing about their booking or enquiry. */
export const OffersTick = ({ className = "" }: { className?: string }) => (
  <label className={`flex items-start gap-3 text-sm text-muted ${className}`}>
    <input name="offers" type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-roof" />
    {OFFERS_WORDING}
  </label>
);
