import { describe, expect, it } from "vitest";
import { evaluate, FUTURES, normalizePlan, TODAY_PLAN, waterLevelFt, type FuturePlan, type IndicatorId, type Stress } from "./model";
import { testBaseline } from "./testBaseline";

const base = testBaseline();
const ORDINARY: Stress = { rainIn: 1, sea: "ordinary" };
const SANDY_2050: Stress = { rainIn: 2.13, sea: "sandy-2050s" };
const get = (plan: Partial<FuturePlan>, stress: Stress, id: IndicatorId) =>
  evaluate(base, normalizePlan({ ...TODAY_PLAN, ...plan }, base), stress).find((i) => i.id === id)!;

describe("plans share one curb and one roof", () => {
  it("never gives away more than the whole curb or the whole roof", () => {
    const plan = normalizePlan({ ...TODAY_PLAN, curbRainPct: 80, curbWalkPct: 70, roofGreenPct: 90, roofWhitePct: 90 }, base);
    expect(plan.curbRainPct + plan.curbWalkPct).toBeLessThanOrEqual(100);
    expect(plan.roofGreenPct + plan.roofWhitePct).toBeLessThanOrEqual(100);
  });

  it("turns nonsense from a shared link into a valid plan", () => {
    const plan = normalizePlan({ curbRainPct: NaN, curbWalkPct: -40, roofGreenPct: 1e9, roofWhitePct: Infinity, retrofitPct: 33.7, stations: 99, rampsPct: "x", gateFt: 3 } as never, base);
    expect(plan).toEqual({ curbRainPct: 0, curbWalkPct: 0, roofGreenPct: 100, roofWhitePct: 0, retrofitPct: 35, stations: 2, rampsPct: 0, gateFt: 0 });
  });

  it("offers four futures that each put something first", () => {
    expect(FUTURES).toHaveLength(4);
    for (const future of FUTURES) expect(normalizePlan(future.plan(base), base)).toEqual(future.plan(base));
  });
});

describe("evaluate", () => {
  it("changes nothing when nothing is changed", () => {
    for (const stress of [ORDINARY, SANDY_2050]) {
      for (const indicator of evaluate(base, TODAY_PLAN, stress)) {
        expect([indicator.low, indicator.high]).toEqual([indicator.today.low, indicator.today.high]);
      }
    }
  });

  it("reports every result as an ordered range, in every future and test", () => {
    for (const future of FUTURES) {
      for (const sea of ["ordinary", "sandy", "sandy-2050s", "sandy-2080s"] as const) {
        for (const rainIn of [1, 2.13, 3.66] as const) {
          for (const indicator of evaluate(base, future.plan(base), { rainIn, sea })) {
            expect(Number.isFinite(indicator.low) && Number.isFinite(indicator.high)).toBe(true);
            expect(indicator.low).toBeLessThanOrEqual(indicator.high);
            expect(indicator.low).toBeGreaterThanOrEqual(0);
            expect(indicator.high).toBeLessThanOrEqual(indicator.max);
          }
        }
      }
    }
  });

  it("does not let green streets lower the harbor", () => {
    expect(get({ curbRainPct: 100, roofGreenPct: 100 }, SANDY_2050, "below-water")).toMatchObject(get({}, SANDY_2050, "below-water"));
  });

  it("does nothing with a gate lower than the water", () => {
    const low = get({ gateFt: 9 }, SANDY_2050, "below-water");
    expect([low.low, low.high]).toEqual([low.today.low, low.today.high]);
  });

  it("keeps the failure case beside a gate that is high enough", () => {
    const shut = get({ gateFt: 22 }, SANDY_2050, "below-water");
    expect([shut.low, shut.high]).toEqual([0, 0]);
    expect(shut.ifItFails).toEqual(shut.today);
  });

  it("is unsure when the gate is inside the range of the water", () => {
    const [low, high] = waterLevelFt("sandy-2080s");
    const middle = get({ gateFt: Math.round((low + high) / 2) }, { rainIn: 1, sea: "sandy-2080s" }, "below-water");
    expect(middle.low).toBe(0);
    expect(middle.high).toBe(middle.today.high);
  });

  it("holds back a smaller share of a larger storm, and possibly nothing from rain gardens", () => {
    const small = get({ curbRainPct: 60, roofGreenPct: 50 }, { rainIn: 1, sea: "ordinary" }, "rain-kept");
    const large = get({ curbRainPct: 60, roofGreenPct: 50 }, { rainIn: 3.66, sea: "ordinary" }, "rain-kept");
    expect(small.high).toBeGreaterThan(large.high);
    expect(get({ curbRainPct: 60 }, { rainIn: 3.66, sea: "ordinary" }, "rain-kept").low).toBe(0);
  });

  it("lets gardens catch only what runs off streets and sidewalks, never roof water", () => {
    const all = get({ curbRainPct: 100 }, ORDINARY, "rain-kept");
    const streetShare = (100 * (base.streets.areaM2 + base.streets.sidewalkM2)) / base.place.landAreaM2;
    expect(all.high).toBeLessThan(streetShare * 1.15);
    expect(all.high).toBeGreaterThan(streetShare * 0.85);
  });

  it("leaves storm gates open on an ordinary tide", () => {
    const calm = get({ gateFt: 22 }, { rainIn: 1, sea: "ordinary" }, "below-water");
    expect([calm.low, calm.high]).toEqual([calm.today.low, calm.today.high]);
    expect(calm.ifItFails).toBeUndefined();
  });

  it("applies retrofit savings to offices only", () => {
    const energy = get({ retrofitPct: 100 }, ORDINARY, "energy");
    const office = base.energy.groups.find((g) => g.use === "office")!.siteEnergyKbtu;
    const total = base.energy.groups.reduce((sum, g) => sum + g.siteEnergyKbtu, 0);
    expect(energy.low / energy.today.low).toBeCloseTo((total - 0.37 * office) / total, 6);
    expect(energy.high / energy.today.low).toBeCloseTo((total - 0.18 * office) / total, 6);
  });

  it("takes curb space from loading and parking whoever gets it", () => {
    expect(get({ curbRainPct: 30, curbWalkPct: 20 }, ORDINARY, "curb-left").low).toBe(50);
  });

  it("opens corners in the order recorded in the baseline", () => {
    expect(get({ stations: 1 }, ORDINARY, "step-free").low).toBeCloseTo(60);
    expect(get({ stations: 2 }, ORDINARY, "step-free").low).toBeCloseTo(80);
  });

  it("names a claim and a reason for every range", () => {
    for (const indicator of evaluate(base, TODAY_PLAN, ORDINARY)) {
      expect(indicator.claimId).toMatch(/^[a-z-]+$/);
      expect(indicator.why.length).toBeGreaterThan(20);
    }
  });
});
