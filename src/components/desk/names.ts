import type { Flat } from "@/lib/flats";

/** For staff only: this one names the unit. */
export const flatName = (f: Pick<Flat, "complex_name" | "block_tower" | "unit">) => `${[f.unit, f.complex_name].filter(Boolean).join(", ")}`;
