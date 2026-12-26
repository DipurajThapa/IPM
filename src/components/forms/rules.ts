/**
 * Which questions a form asks, decided only by the answers already given.
 * The same answers always give the same questions. A question that is not asked is not on the page, so nothing is sent for it.
 */
export type Answers = Record<string, string | undefined>;

export const NEEDS = ["Rent it out", "Look after it while empty", "Manage it with a tenant in it", "Not sure yet"];
export const ELSEWHERE = "Somewhere else in Joka";

export function ownerQuestions({ need = NEEDS[0], complex, state, lives }: Answers) {
  // Only someone hoping to let the flat is asked about letting it. The other two choices already say who is in it.
  const letting = need === NEEDS[0] || need === NEEDS[3];
  return {
    building: complex === ELSEWHERE,
    state: letting,
    freeFrom: letting && (state === "Rented out" || state === "Lived in by family"),
    furnishing: letting,
    hopes: letting,
    rentNow: need === NEEDS[2],
    keys: lives === "Elsewhere in India" || lives === "Outside India",
  };
}

export const renterQuestions = ({ moveIn }: Answers) => ({ month: moveIn === "Later" });

/** Read after every change, so one handler on the form drives every rule. */
export const answersOf = (form: HTMLFormElement) => Object.fromEntries(new FormData(form)) as Answers;
