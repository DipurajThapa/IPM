import { describe, expect, it } from "vitest";
import { ApiError, readJson } from "@/lib/api-helpers";

const post = (body: string) => new Request("http://localhost/x", { method: "POST", body });

describe("readJson", () => {
  it("reads a normal body and stops a huge one", async () => {
    expect(await readJson(post('{"a":1}'))).toEqual({ a: 1 });
    await expect(readJson(post(JSON.stringify({ a: "x".repeat(40_000) })))).rejects.toBeInstanceOf(ApiError);
  });
});
