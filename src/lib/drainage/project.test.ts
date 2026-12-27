import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SQ_FT_PER_M2 } from "@/lib/agri/gi";
import { buildBrief, flushingSite, REFERENCE_SCENARIO, type BriefSite, type FieldScenario } from "@/lib/agri/parkingFieldBrief";
import { ownBriefSite, type OwnSite } from "@/lib/agri/siteBrief";
import { lots } from "@/lib/city/lots";
import { depthIn, EXAMPLE, rainfall } from "./design";
import { drainageLink, halfStreetLink } from "./links";
import { projectFromParams } from "./project";
import { editInputs, inspectStudy, layoutId, newDraft, restoreStudy, saveStudy, seriesCsv } from "./record";
import { route } from "./route";

const now = new Date("2026-12-27T10:30:00Z");
const queens = flushingSite(JSON.parse(readFileSync("public/data/demos/flushing-parking-field.json", "utf8")));
const read = (link = "/drainage") => projectFromParams(new URL(link, "https://test.example").searchParams, queens);
const brief = (site: BriefSite, scenario: FieldScenario) => {
  const result = buildBrief(site, scenario);
  if (!result.ok) throw new Error(result.problems.join(" "));
  return result.brief;
};

describe("Handoff and private records", () => {
  it("starts with Half Street and carries each of its three controls", () => {
    expect(read()?.initial).toEqual(EXAMPLE);
    const hs = read(halfStreetLink(2.6, 45, true))!;
    expect(hs.initial).toMatchObject({ rainIn: 2.6, availablePct: 45, gardenDepth: depthIn("garden", "low"), pavingDepth: depthIn("paving", "low") });
    expect(hs.back).toBe("/city/half-street");
    expect(hs.jurisdiction).toBe("dc");
  });
  it("round-trips an exact measured catchment without associating it with an example or a weather station", async () => {
    const p = read("/drainage?lot=measured&name=Yard+B&area=17280.25")!;
    expect(p.site).toMatchObject({ name: "Yard B", ring: [] });
    expect(p.areaFt2).toBe(17280.25);
    expect(p.jurisdiction).toBe("unknown");
    expect(p.initial).toMatchObject({ gardenPct: 6, gardenRunon: 60, pavingPct: 0, rainIn: 1 });
    const d = newDraft(p);
    const file = saveStudy(p, d, now);
    expect((await inspectStudy(file)).project).toEqual(p);
    const other = read("/drainage?lot=measured&name=Yard+A&area=17280.25")!;
    expect(() => restoreStudy(other, file)).toThrow();
    d.weather = { issued: now.toISOString(), start: now.toISOString(), hourlyMm: Array(24).fill(1), grid: "AAA/12,90" };
    expect(() => saveStudy(p, d, now)).toThrow(/mapped location/);
    for (const value of [1000, 435600]) expect(read("/drainage?lot=measured&name=Area&area=" + value)?.areaFt2).toBe(value);
  });
  it("opens the actual footprint and connected asphalt of a single alternative on every example", () => {
    for (const site of [queens, ...lots.map((l) => l.site)]) {
      const b = brief(site, { stormId: "own", ownIn: 4, edgesPct: 15, permeablePct: 46 });
      for (const option of b.options) {
        const p = read(drainageLink(b, option.id))!;
        expect(p.areaFt2).toBeCloseTo(site.areaM2 * SQ_FT_PER_M2);
        expect(p.initial.rainIn).toBeCloseTo(4);
        const run = route(p.initial, p.areaFt2, rainfall(4, 120, "uniform"));
        expect(run.pondInflow).toBeCloseTo(option.central / 0.3048 ** 3, 2);
        expect(run.cells.find((c) => c.footprint > 0)!.connected).toBeCloseTo(option.contributingM2 * SQ_FT_PER_M2, 3);
        expect(p.jurisdiction).toBe(site === queens ? "nyc" : "dc");
      }
    }
    const heavy = brief(queens, { ...REFERENCE_SCENARIO, stormId: "heavy" });
    expect(read(drainageLink(heavy))!.initial.rainIn).toBeCloseTo(heavy.storm.mm / 25.4);
  });
  it("round-trips a drawn boundary and explicitly labeled gauge total without another live request", () => {
    const own: OwnSite = {
      name: "Test lot",
      spaces: 25,
      corners: [
        [-73, 41],
        [-73.001, 41],
        [-73.001, 41.001],
        [-73, 41.001],
      ],
    };
    const source = ownBriefSite(own, { id: "TESTGAUGE", dailyMm: [0, 5.12345, 24.56789], name: "Test gauge", distanceKm: 2 }, now);
    const b = brief(source, { ...REFERENCE_SCENARIO, stormId: "heavy", gardenCost: 10 });
    const p = read(drainageLink(b))!;
    expect(p.site.ring).toEqual(source.ring);
    expect(p.initial.rainIn).toBeCloseTo(b.storm.mm / 25.4);
    expect(p.initial.durationMin).toBe(1440);
    expect(p.source).toContain("not rechecked");
    expect(p.jurisdiction).toBe("unknown");
    expect(p.back).toContain("gauge=TESTGAUGE");
    expect(p.back).toContain("gardencost=10");
  });
  it.each([
    "lot=measured&area=18000",
    "lot=measured&name=%20&area=17000",
    "lot=measured&name=Lot&area=999",
    "lot=measured&name=Lot&area=435601",
    "lot=measured&name=Lot&area=4100&gauge=ABC",
    "lot=measured&name=Lot&area=NaN",
    "lot=nothing",
    "lot=queens&layout=both",
    "outline=bad",
    "lot=queens&garden=NaN",
    "lot=queens&lot=queens",
    "lot=48110941&layout=both&free=101",
    "lot=48110941&layout=both&storage=broken",
    "lot=queens&storm=heavy&depth=20",
    "lot=queens&gauge=fake",
    "lot=48110941&decision=approved",
    "lot=queens&dailyMm=8",
  ])("rejects invalid handoff %s", (query) => {
    expect(read("/drainage?" + query)).toBeNull();
  });
  it("reconstructs the original lot and scenario before asking to replace work", async () => {
    const p = read(halfStreetLink(1.5, 20, true))!;
    const draft = newDraft(p);
    draft.inputs.rainIn = "3.815";
    const opened = await inspectStudy(saveStudy(p, draft, now));
    expect(opened.project.query).toEqual(p.query);
    expect(opened.project.id).toBe(p.id);
    expect(opened.draft).toEqual(draft);
    const mismatch = saveStudy({ ...p, query: "lot=48102054" }, draft, now);
    await expect(inspectStudy(mismatch)).rejects.toThrow(/another outline/);
  });
  it("round-trips only inputs and invalidates attestations on design changes, not storm changes", () => {
    const p = read()!;
    const draft = newDraft(p);
    draft.evidence.garden.report = "Private record";
    draft.evidence.garden.reviewed = draft.evidence.agreement.signed = draft.code.scope = true;
    const file = saveStudy(p, draft, now);
    expect(JSON.parse(file).reopen).not.toContain("Private");
    expect(restoreStudy(p, file)).toEqual(draft);
    expect(editInputs(draft, { availablePct: "70" }).evidence.garden.reviewed).toBe(true);
    const changed = editInputs(draft, { diameterIn: "18" });
    expect(layoutId(p, { ...EXAMPLE, standingIn: 3, rainIn: 7 })).toEqual(layoutId(p, EXAMPLE));
    expect(layoutId(p, { ...EXAMPLE, diameterIn: 18 })).not.toEqual(layoutId(p, EXAMPLE));
    expect(changed.evidence.garden.report).toBe("Private record");
    expect(changed.evidence.garden.reviewed).toBe(false);
    expect(changed.evidence.agreement.signed).toBe(false);
    expect(changed.code.scope).toBe(false);
    expect(() => restoreStudy(read("/drainage?lot=queens")!, file)).toThrow(/another outline/);
    for (const invalid of [
      file.slice(0, -1),
      file.replace("Private record", "Other valid notes"),
      file.replace('"rainIn": "4"', '"rainIn": "-5"'),
      file.replace("drainage-v1", "drainage-v2"),
      JSON.stringify({ ...JSON.parse(file), approved: true }),
      file.replace("Private record", "x".repeat(190)),
    ])
      expect(() => restoreStudy(p, invalid)).toThrow();
  });
  it("exports numeric samples for the selected run with no spreadsheet formulas or private data", () => {
    const r = route(EXAMPLE, read()!.areaFt2, [0, 0.5, 2]);
    const csv = seriesCsv(r).trim().split("\r\n");
    expect(csv).toHaveLength(r.series.length + 1);
    expect(csv[0]).toContain("low_point_depth_in");
    expect(csv.slice(1).every((row) => row.split(",").every((x) => x && Number.isFinite(Number(x))))).toBe(true);
    expect(Number(csv[4].split(",")[1])).toBeCloseTo(2.5);
  });
});
