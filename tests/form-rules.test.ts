import { describe, expect, it } from "vitest";
import { ELSEWHERE, NEEDS, ownerQuestions, renterQuestions } from "@/components/forms/rules";

describe("which questions a form asks", () => {
  it("asks about letting only when the flat may be let", () => {
    expect(ownerQuestions({})).toMatchObject({ state: true, furnishing: true, hopes: true, rentNow: false, freeFrom: false, keys: false, building: false });
    expect(ownerQuestions({ need: NEEDS[1], state: "Rented out" })).toMatchObject({ state: false, furnishing: false, hopes: false, freeFrom: false, rentNow: false });
    expect(ownerQuestions({ need: NEEDS[2] })).toMatchObject({ rentNow: true, hopes: false });
  });

  it("follows the earlier answers", () => {
    expect(ownerQuestions({ state: "Rented out", lives: "Outside India", complex: ELSEWHERE })).toMatchObject({ freeFrom: true, keys: true, building: true });
    expect(renterQuestions({ moveIn: "Later" }).month).toBe(true);
    expect(renterQuestions({ moveIn: "Right away" }).month).toBe(false);
  });
});
