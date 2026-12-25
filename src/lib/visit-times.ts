const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const INDIA = 5.5 * HOUR;
const FIRST_HOUR = 10;
const LAST_HOUR = 17;
const OPEN = 9.5 * HOUR;
const CLOSE = 18.5 * HOUR;
const NOTICE = 2 * HOUR;
const MAX_DAYS_AHEAD = 60;
export const VISIT_LENGTH = HOUR;

const indiaMidnight = (ms: number) => Math.floor((ms + INDIA) / DAY) * DAY - INDIA;
const isSunday = (midnight: number) => new Date(midnight + INDIA).getUTCDay() === 0;

/** Hourly visit times from 10 am to 5 pm in India, Monday to Saturday. */
export function visitSlots(now: number, days: number): number[] {
  const slots: number[] = [];
  for (let d = 0; d < days; d++) {
    const midnight = indiaMidnight(now) + d * DAY;
    if (isSunday(midnight)) continue;
    for (let h = FIRST_HOUR; h <= LAST_HOUR; h++) {
      const start = midnight + h * HOUR;
      if (start >= now + NOTICE) slots.push(start);
    }
  }
  return slots;
}

export function checkVisitTime(start: number, now: number): void {
  if (!Number.isFinite(start) || start < now + NOTICE) throw new Error("VISIT_IN_PAST");
  if (start > now + MAX_DAYS_AHEAD * DAY) throw new Error("VISIT_TOO_FAR");
  const midnight = indiaMidnight(start);
  if (isSunday(midnight) || start - midnight < OPEN || start + VISIT_LENGTH - midnight > CLOSE) throw new Error("VISIT_OUTSIDE_HOURS");
  if ((start - midnight) % HOUR !== 0) throw new Error("VISIT_NOT_ON_THE_HOUR");
}

export function visitTimeText(start: number | string | Date): string {
  return new Date(start).toLocaleString("en-IN", {
    weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata",
  });
}
