import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { claimsFor, standingOf, type Finding } from "./evidence";
import { INDICATORS } from "./model";
import { PUBLICATIONS } from "./publications";
import { fold, noiseLine, plateColumn, type PatternsFile } from "./patterns";
import type { FuturesBaseline } from "./types";

const read = <T>(name: string) => JSON.parse(readFileSync(resolve(__dirname, `../../../public/data/futures/${name}.json`), "utf8")) as T;
const baseline = read<FuturesBaseline>("baseline");
const patterns = read<PatternsFile>("patterns");
const claims = claimsFor(baseline, patterns);
const f = (stance: Finding["stance"], basis: Finding["basis"]): Finding => ({ stance, basis, text: "x", sources: ["lab"] });

describe("standing is computed from the findings", () => {
  it("needs something measured in New York and nothing against", () => {
    expect(standingOf([f("for", "new-york"), f("limits", "model")])).toBe("supported");
    expect(standingOf([f("for", "elsewhere")])).toBe("unresolved");
    expect(standingOf([f("for", "model")])).toBe("unresolved");
    expect(standingOf([])).toBe("unresolved");
  });
  it("is unresolved when findings point both ways", () => {
    expect(standingOf([f("for", "here"), f("against", "elsewhere")])).toBe("unresolved");
  });
  it("is contradicted only by something measured", () => {
    expect(standingOf([f("against", "here")])).toBe("contradicted");
    expect(standingOf([f("against", "model")])).toBe("unresolved");
    expect(standingOf([f("against", "new-york"), f("for", "elsewhere")])).toBe("unresolved");
  });
});

describe("the ledger", () => {
  it("backs every indicator with a claim that says it is used there", () => {
    for (const indicator of INDICATORS) expect(claims.find((c) => c.id === indicator.claimId)?.usedBy, indicator.id).toContain(indicator.id);
  });
  it("gives every claim a source, an assumption and an unknown", () => {
    const known = new Set([...Object.keys(PUBLICATIONS), ...baseline.sources.map((s) => s.id), "lab", "futures-daily-series"]);
    for (const claim of claims) {
      expect(claim.findings.length).toBeGreaterThan(0);
      expect(claim.assumptions.length).toBeGreaterThan(0);
      expect(claim.unknown.length).toBeGreaterThan(10);
      for (const finding of claim.findings) {
        expect(finding.sources.length).toBeGreaterThan(0);
        for (const id of finding.sources) expect(known.has(id), `${claim.id}: ${id}`).toBe(true);
      }
    }
  });
  it("keeps contradictions in view: most claims are not settled", () => {
    const standings = claims.map((c) => standingOf(c.findings));
    expect(standings.filter((s) => s !== "supported").length).toBeGreaterThan(claims.length / 2);
    expect(standings).toContain("contradicted");
  });
  it("only says what the daily records still show", () => {
    const weekly = (id: "complaints" | "rain") => fold(plateColumn(patterns.series, id), 7).explained > noiseLine(plateColumn(patterns.series, id), 7, 99, 1);
    expect(weekly("complaints")).toBe(true);
    expect(weekly("rain")).toBe(false);
  });
  it("links every publication", () => {
    for (const p of Object.values(PUBLICATIONS)) expect(p.url).toMatch(/^https:\/\//);
  });
});
