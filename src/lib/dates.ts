import { z } from "zod";

const isRealDay = (s: string) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

/** A day that exists. 31 February does not. */
export const calendarDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.").refine(isRealDay, "That date does not exist. Check the day and month.");
