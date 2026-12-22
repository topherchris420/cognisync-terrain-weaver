import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { sha256 } from "./sha256";

const node = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

describe("sha256", () => {
  it("matches the published digest of “abc”", () => {
    expect(sha256("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  // 55, 56, 63 and 64 bytes are where the padding moves into another block.
  it.each([0, 1, 55, 56, 57, 63, 64, 65, 119, 120, 1000])("matches Node on %i bytes", (n) => {
    expect(sha256("x".repeat(n))).toBe(node("x".repeat(n)));
  });

  it("hashes text as UTF-8", () => {
    for (const text of ["28,546 ft²", "São Paulo", "駐車場", "🅿️"]) expect(sha256(text)).toBe(node(text));
  });
});
