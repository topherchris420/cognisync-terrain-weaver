import { describe, expect, it } from "vitest";
import { EXAMPLE } from "./design";
import { assessInfiltration, blankEvidence, type Evidence } from "./infiltration";

const assess = (e: Evidence, when = "2026-12-27") => assessInfiltration(EXAMPLE, e, when);
const field = {
  readings: "1.3, 0.8, 2.5",
  factor: "2",
  bottomPct: "75",
  reviewed: true,
  asBuilt: true,
  date: "2026-11-22",
  validThrough: "2027-11-22",
  report: "Example field record",
};
const agreement = {
  provider: "Example provider",
  document: "Test file",
  minimum: ".8",
  start: "2026-11-01",
  end: "2027-12-31",
  conditions: "Inspect quarterly",
  remedy: "Repair and retest",
  signed: true,
};
const example = { garden: field, paving: field, agreement };

describe("Infiltration evidence and external terms", () => {
  it("starts at zero and never uses a contract, mapped soil, or unreviewed rate as a credit", () => {
    const empty = assess(blankEvidence());
    expect(empty.rates).toEqual({ garden: 0, paving: 0 });
    expect(empty.guarantee.status).toBe("none");
    const contract = assess({ ...blankEvidence(), agreement });
    expect(contract.rates).toEqual(empty.rates);
    expect(contract.guarantee.status).toBe("unverified");
    for (const change of [
      { report: "" },
      { date: "2026-02-30" },
      { date: "2027-01-01" },
      { validThrough: "2025-04-12" },
      { factor: "0.25" },
      { readings: ".3,,.7" },
      { readings: "1,no" },
      { readings: "2,-1" },
      { reviewed: false },
      { bottomPct: "200" },
    ]) {
      const r = assess({ ...example, garden: { ...field, ...change } });
      expect(r.rates.garden).toBe(0);
      expect(r.guarantee.status).not.toBe("supported");
    }
  });
  it("uses the slowest test, divides by the safety factor, caps the rate and limits the base area", () => {
    const result = assess(example);
    expect(result.rates.garden).toBeCloseTo((0.8 / 2) * 0.75);
    expect(result.cells[0].drawdownHours).toBeCloseTo(EXAMPLE.gardenDepth / 0.3);
    expect(result.cells[0].target).toBe(0.722);
    expect(assess({ ...example, garden: { ...field, readings: "25" } }).rates.garden).toBeCloseTo(5 * 0.75);
    expect(assess({ ...example, garden: { ...field, readings: "1,0" } }).cells[0].drawdownHours).toBeNull();
  });
  it("distinguishes term dates, signed scope, as-built evidence and remedies", () => {
    expect(assess(example).guarantee.status).toBe("supported");
    expect(assess(example, "2026-10-31").guarantee.status).toBe("future");
    expect(assess(example, "2027-11-23").guarantee.status).toBe("unverified");
    expect(assess(example, "2028-01-01").guarantee.status).toBe("expired");
    for (const change of [{ signed: false }, { remedy: " " }, { minimum: "0" }, { start: "2028-01-01" }])
      expect(assess({ ...example, agreement: { ...agreement, ...change } }).guarantee.status).toBe("incomplete");
    expect(assess({ ...example, paving: { ...field, asBuilt: false } }).guarantee.status).toBe("unverified");
    expect(assess({ ...example, paving: { ...field, date: "2026-10-01" } }).guarantee.status).toBe("unverified");
    expect(assess({ ...example, garden: { ...field, readings: ".7" } }).guarantee.status).toBe("below");
    expect(assess({ ...example, agreement: { ...agreement, minimum: ".2" } }).guarantee.reason).toContain("insufficient");
  });
});
