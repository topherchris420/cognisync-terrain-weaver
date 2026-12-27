import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearDraft, readDraft, saveDraft, type OutlineDraft } from "./outlineDraft";

const draft = (patch: Partial<OutlineDraft> = {}): OutlineDraft => ({ from: "find:12 Main Street", corners: [[-74.0025, 41.93], [-74.0018, 41.93]], name: "Main Street", named: false, spaces: "40", ...patch });

beforeEach(() => sessionStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("an unfinished outline", () => {
  it("comes back at the address it was started from, and at a plain start", () => {
    saveDraft(draft());
    expect(readDraft("find:12 Main Street")).toEqual(draft());
    expect(readDraft("")).toEqual(draft());
    clearDraft();
    expect(readDraft("")).toBeNull();
  });

  it("does not follow the visitor to another lot", () => {
    saveDraft(draft());
    expect(readDraft("find:9 Broad Street")).toBeNull();
    expect(readDraft("madison")).toBeNull();
  });

  it("keeps edits to a finished brief with that brief", () => {
    saveDraft(draft({ from: "edit:abc" }));
    expect(readDraft("")).toBeNull();
    expect(readDraft("edit:abc")).toEqual(draft({ from: "edit:abc" }));
  });

  it.each([
    ["damaged JSON", "{"],
    ["another shape", JSON.stringify({ corners: "none" })],
    ["no corners", JSON.stringify(draft({ corners: [] }))],
    ["corners off the globe", JSON.stringify(draft({ corners: [[-74, 412]] }))],
    ["too many corners", JSON.stringify(draft({ corners: Array.from({ length: 500 }, () => [-74, 41]) }))],
  ])("ignores %s", (_, stored) => {
    saveDraft(draft());
    sessionStorage.setItem(sessionStorage.key(0)!, stored);
    expect(readDraft("")).toBeNull();
  });

  it("does without storage when the browser blocks it", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => { throw new Error("blocked"); });
    expect(() => { saveDraft(draft()); clearDraft(); }).not.toThrow();
    expect(readDraft("")).toBeNull();
  });
});
