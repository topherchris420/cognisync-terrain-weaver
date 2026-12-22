import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Fixture, ParkingData } from "./fixtures";
import { longTermCapture, retrofitCost, stormCapture } from "./gi";
import {
  buildFieldBrief,
  costBasis,
  describeTradeoff,
  flushingSite,
  formatArea,
  formatCubicMetres,
  formatVolume,
  keptOut,
  PARKING_FIELD_OPTIONS,
  parkingFieldComparison,
  parkingStorms,
  readScenario,
  REFERENCE_SCENARIO,
  scenarioQuery,
  spacesByArea,
  storageDepthInches,
  unitCostPerSqFt,
  type FieldBrief,
  type FieldScenario,
} from "./parkingFieldBrief";

const load = () => JSON.parse(readFileSync("public/data/demos/flushing-parking-field.json", "utf8")) as Fixture<ParkingData>;

function ready(scenario: Partial<FieldScenario> = {}, fixture = load()): FieldBrief {
  const result = buildFieldBrief(fixture, { ...REFERENCE_SCENARIO, ...scenario });
  if (!result.ok) throw new Error(result.problems.join(" "));
  return result.brief;
}

describe("Flushing field brief", () => {
  it.each([5, 25.4, 80])("uses the same %s mm storm for both scenarios and the existing model", (mm) => {
    const area = 2652;
    const { baseline, options } = parkingFieldComparison(area, mm);
    expect(baseline).toBe(stormCapture(area, mm, []).baselineRunoffM3);
    expect(options.map(({ id }) => id)).toEqual(["edges", "permeable"]);
    options.forEach((option, i) => {
      const inputs = [PARKING_FIELD_OPTIONS[i].allocation];
      expect(option.central).toBe(stormCapture(area, mm, inputs, "central").retrofitRunoffM3);
      expect(option.lower).toBe(stormCapture(area, mm, inputs, "high").retrofitRunoffM3);
      expect(option.upper).toBe(stormCapture(area, mm, inputs, "low").retrofitRunoffM3);
      expect(option.lower).toBeLessThanOrEqual(option.central);
      expect(option.central).toBeLessThanOrEqual(option.upper);
    });
  });
  it("treats touching ranges as indistinguishable", () => {
    expect(parkingFieldComparison(2652, 0).rangesOverlap).toBe(true);
  });
});

describe("same storm, one change", () => {
  it.each(["typical", "inch", "heavy", "max"])("holds the storm, the untreated lot and the other option fixed (%s)", (stormId) => {
    const before = ready({ stormId });
    const garden = ready({ stormId, edgesPct: 9 });
    const paving = ready({ stormId, permeablePct: 20 });
    for (const after of [garden, paving]) {
      expect(after.storm).toEqual(before.storm);
      expect(after.baseline).toBe(before.baseline);
      expect(after.site).toEqual(before.site);
    }
    expect(garden.options[1]).toEqual(before.options[1]);
    expect(garden.options[0].central).toBeLessThan(before.options[0].central);
    expect(paving.options[0]).toEqual(before.options[0]);
    expect(paving.options[1].central).toBeGreaterThan(before.options[1].central);
  });

  it("changes only the area: practice, loading and storage come from the reference options", () => {
    const brief = ready({ edgesPct: 8, permeablePct: 25 });
    brief.options.forEach((o, i) => {
      const allocation = { ...PARKING_FIELD_OPTIONS[i].allocation, footprintShare: [0.08, 0.25][i] };
      expect(o.allocation).toEqual(allocation);
      expect(o.central).toBe(stormCapture(brief.site.areaM2, brief.storm.mm, [allocation]).retrofitRunoffM3);
      expect(o.cost).toEqual(retrofitCost(brief.site.areaM2, [allocation]).total);
    });
  });

  it("keeps the reference result", () => {
    const brief = ready();
    expect(brief.baseline).toBeCloseTo(53.3, 1);
    expect(brief.options.map((o) => Number(o.central.toFixed(1)))).toEqual([18.1, 13.3]);
    expect(brief.cautions).toEqual([]);
  });
});

describe("missing and invalid inputs", () => {
  const withheld = (scenario: Partial<FieldScenario>, edit: (f: Fixture<ParkingData>) => void = () => undefined) => {
    const fixture = load();
    edit(fixture);
    const result = buildFieldBrief(fixture, { ...REFERENCE_SCENARIO, ...scenario });
    expect(result).not.toHaveProperty("brief");
    return result.ok ? "" : result.problems.join(" ");
  };

  it.each([0, 16, -6, 6.5, Number.NaN, Number.POSITIVE_INFINITY])("withholds the brief for a rain garden share of %s", (edgesPct) => {
    expect(withheld({ edgesPct })).toMatch(/Rain garden needs a whole share/);
  });
  it.each([4, 51, Number.NaN])("withholds the brief for a paving share of %s", (permeablePct) => {
    expect(withheld({ permeablePct })).toMatch(/Permeable paving needs a whole share/);
  });
  it.each(["", "hurricane", "toString"])("withholds the brief for the storm %j", (stormId) => {
    expect(withheld({ stormId })).toMatch(/not one of those offered/);
  });
  it.each([undefined, null, 0, -1, Number.NaN, "2652"])("withholds the brief when the lot area is %s", (area) => {
    expect(withheld({}, (f) => Object.assign(f.data.site, { areaM2: area }))).toMatch(/lot area is missing/);
  });
  it("withholds the brief without an outline, a source date or a hash", () => {
    expect(withheld({}, (f) => Object.assign(f.data.site, { ring: [] }))).toMatch(/outline/);
    expect(withheld({}, (f) => Object.assign(f.provenance, { retrievedAt: "" }))).toMatch(/source date/);
    expect(withheld({}, (f) => Object.assign(f.provenance, { contentHash: "" }))).toMatch(/hash/);
    expect(withheld({}, (f) => Object.assign(f, { data: undefined, provenance: undefined }))).toMatch(/lot area is missing/);
  });
  it("withholds a gauge storm when the record is empty, and still offers the published depth", () => {
    const empty = (f: Fixture<ParkingData>) => {
      f.data.rain.dailyMm = f.data.rain.dailyMm.map(() => null);
    };
    for (const stormId of ["typical", "heavy", "max"]) expect(withheld({ stormId }, empty)).toMatch(/no usable rain depth/);
    const fixture = load();
    empty(fixture);
    expect(ready({}, fixture).storm.mm).toBe(25.4);
  });

  it("leaves missing gauge days out instead of counting them as dry", () => {
    const wet = [10, 20, 30];
    expect(parkingStorms([...wet, null, null, null])).toEqual(parkingStorms(wet));
    const lot = [{ practice: "bioretention" as const, footprintShare: 0.06, loadingRatio: 10 }];
    expect(longTermCapture(2652, [30, 0, 30], lot).captureShare).toBeGreaterThan(0);
    const gap = longTermCapture(2652, [30, Number.NaN, 30], lot);
    expect([gap.captureShare, gap.retrofitRunoffM3, gap.overflowDays]).toEqual([Number.NaN, Number.NaN, Number.NaN]);
  });

  it("does not invent a parking count", () => {
    for (const capacity of [undefined, "", "many", "0"]) {
      const fixture = load();
      Object.assign(fixture.data.site.osmTags, { capacity });
      expect(ready({}, fixture).site.counts).toEqual([82]);
    }
    expect(ready().site.counts).toEqual([82, 87]);
  });
});

describe("shared links", () => {
  it("round-trips a scenario and defaults only what is absent", () => {
    const s = { stormId: "heavy", edgesPct: 9, permeablePct: 40 };
    expect(readScenario(new URLSearchParams(scenarioQuery(s)))).toEqual(s);
    expect(readScenario(new URLSearchParams(""))).toEqual(REFERENCE_SCENARIO);
  });
  it.each(["", "abc", "6.5", "-6", "1e1", " 6"])("does not guess at garden=%j", (raw) => {
    expect(readScenario(new URLSearchParams({ garden: raw })).edgesPct).toBeNaN();
  });
});

describe("the preparer’s own storm and costs", () => {
  const own = { ...REFERENCE_SCENARIO, stormId: "own", ownIn: 4.5, ownBasis: "10-year, 24-hour, NOAA Atlas 14", gardenCost: 22 };
  it("run through the same model, and say whose they are", () => {
    const brief = ready(own);
    const [garden, paving] = brief.options;
    expect(brief.storm).toMatchObject({ basis: "own", detail: "“10-year, 24-hour, NOAA Atlas 14”, as entered by the preparer and not checked" });
    expect(garden.central).toBe(stormCapture(brief.site.areaM2, 4.5 * 25.4, [garden.allocation]).retrofitRunoffM3);
    expect(garden.cost.central).toBeCloseTo(garden.footprintM2 * 10.7639 * 22, 0);
    expect(garden.cost.low).toBe(garden.cost.high);
    expect(unitCostPerSqFt(garden)).toBe("$22/ft², the preparer’s");
    // The other option keeps its published range.
    expect(paving.cost).toEqual(ready().options[1].cost);
    expect(costBasis(brief.options)).toBe("Unit costs: rain garden entered by the preparer, not checked; the other from published U.S. ranges.");
    expect(describeTradeoff(brief).join(" ")).not.toContain("cost ranges overlap");
  });
  it("say so when no source was given", () => {
    expect(ready({ ...own, ownBasis: undefined }).storm.detail).toBe("entered by the preparer, with no source given");
  });
  it("survive the link", () => {
    expect(readScenario(new URLSearchParams(scenarioQuery(own)))).toEqual(own);
  });
  it("leave a scenario without them exactly as it was", () => {
    expect(scenarioQuery(REFERENCE_SCENARIO)).toBe("storm=inch&garden=6&paving=30");
  });
  it.each([
    ["no depth", { ownIn: undefined }, /storm needs a depth from 0.1 to 20/],
    ["a depth of zero", { ownIn: 0 }, /storm needs a depth/],
    ["a depth in millimetres", { ownIn: 114 }, /storm needs a depth/],
    ["an unreadable depth", { ownIn: Number.NaN }, /storm needs a depth/],
    ["a free garden", { gardenCost: 0 }, /rain garden cost needs to be from \$1 to \$500/],
    ["an unreadable cost", { pavingCost: Number.NaN }, /permeable paving cost needs/],
  ])("withhold the brief for %s", (_, patch, problem) => {
    expect(buildFieldBrief(load(), { ...own, ...patch })).toMatchObject({ ok: false, problems: [expect.stringMatching(problem)] });
  });
  it.each([["depth", "ownIn"], ["gardencost", "gardenCost"], ["pavingcost", "pavingCost"]] as const)("do not guess at an unreadable %s in a link", (key, field) => {
    for (const raw of ["", "abc", "-2", "1e2", "4,5", "2.345", "0x10"]) expect(readScenario(new URLSearchParams({ [key]: raw }))[field], raw).toBeNaN();
    expect(readScenario(new URLSearchParams({ [key]: "4.25" }))[field]).toBe(4.25);
  });
  it("prints the storage depth the model uses", () => {
    expect(ready().options.map(storageDepthInches)).toEqual(["13.0 in (9.4–19.7)", "4.7 in (3.1–7.1)"]);
  });
});

describe("what the brief says", () => {
  it("rounds volumes one way, and never rounds a remainder down to nothing", () => {
    const brief = ready();
    expect([formatVolume(brief, brief.baseline), formatCubicMetres(brief, brief.baseline)]).toEqual(["1,880", "53"]);
    expect(brief.options.map((o) => [formatVolume(brief, o.central), formatVolume(brief, keptOut(brief, o).central), formatCubicMetres(brief, o.central)])).toEqual([
      ["640", "1,240", "18"],
      ["470", "1,410", "13"],
    ]);
    expect([formatVolume(brief, 0.1), formatCubicMetres(brief, 0.3)]).toEqual(["under 10", "under 1"]);
    expect([formatVolume(brief, 0), formatCubicMetres(brief, 0)]).toEqual(["0", "0"]);
    const small = ready({ stormId: "typical" });
    expect([formatVolume(small, 2.93), formatCubicMetres(small, 2.93)]).toEqual(["103", "2.9"]);
    expect(formatArea(2652)).toBe("28,500 ft²");
  });
  it("reports no storage spread as such, and a spread where one exists", () => {
    const span = (stormId: string) => ready({ stormId }).options.map((o) => keptOut(ready({ stormId }), o).span);
    expect(span("inch")).toEqual([null, null]);
    const { site, storm } = ready({ stormId: "heavy" });
    const kept = (i: number, storage: "low" | "high") => {
      const r = stormCapture(site.areaM2, storm.mm, [PARKING_FIELD_OPTIONS[i].allocation], storage);
      return (Math.round(((r.baselineRunoffM3 - r.retrofitRunoffM3) * 35.3147) / 10) * 10).toLocaleString("en-US");
    };
    expect(span("heavy")).toEqual([0, 1].map((i) => `${kept(i, "low")}–${kept(i, "high")}`));
  });
  it("warns when the model treats the whole lot, and when the method is weak", () => {
    expect(ready({ edgesPct: 12 }).cautions.join(" ")).toMatch(/whole lot to the rain garden\. Real grades/);
    expect(ready({ stormId: "typical" }).cautions.join(" ")).toMatch(/less accurate below 0\.50 in/);
  });
  it("states the tradeoff without choosing", () => {
    expect(describeTradeoff(ready()).join(" ")).toMatch(/Permeable paving keeps out more runoff in this storm \(1,410 against 1,240 ft³\).*under these assumptions only/);
    expect(describeTradeoff(ready({ edgesPct: 9 })).join(" ")).toMatch(/The rain garden keeps out more/);
    expect(describeTradeoff(ready({ edgesPct: 12, permeablePct: 45 })).join(" ")).toMatch(/Both options keep out about 1,880 ft³/);
    expect(describeTradeoff(ready({ stormId: "max" })).join(" ")).toMatch(/storage ranges overlap/);
  });
  it("carries both parking counts into the area estimate", () => {
    const brief = ready();
    expect(spacesByArea(brief, 0.06)).toBe("5 spaces");
    expect(spacesByArea(brief, 0.15)).toBe("12–13 spaces");
    expect(spacesByArea({ site: { ...flushingSite(load()), counts: [10] } }, 0.06)).toBe("1 space");
    expect(spacesByArea({ site: { ...flushingSite(load()), counts: [] } }, 0.06)).toBeNull();
  });
  it("prints the published unit costs", () => {
    expect(ready().options.map(unitCostPerSqFt)).toEqual(["$18/ft² ($10–40)", "$18.25/ft² ($5.32–57.35)"]);
  });
});
