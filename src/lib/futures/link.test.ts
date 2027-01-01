import { describe, expect, it } from "vitest";
import { DEFAULT_STRESS, planFor, readView, writeView } from "./link";
import { evaluate, FUTURES, normalizePlan, TODAY_PLAN, type FuturePlan, type Stress } from "./model";
import { testBaseline } from "./testBaseline";
import { rangeText, sameText, valueText, waterSentence } from "./wording";

const base = testBaseline();
const read = (query: string) => readView(new URLSearchParams(query), base);

describe("the address bar", () => {
  it("opens on today, under the default test", () => {
    expect(read("")).toEqual({ choice: "today", yours: null, stress: DEFAULT_STRESS });
  });
  it("comes back to the same view", () => {
    const yours = normalizePlan({ curbRainPct: 35, curbWalkPct: 20, gateFt: 12, stations: 1 }, base);
    for (const view of [{ choice: "yours", yours, stress: { rainIn: 1, sea: "ordinary" } }, { choice: "gate", yours: null, stress: { rainIn: 3.66, sea: "sandy-2080s" } }] as const) {
      expect(read(writeView(view).toString())).toEqual(view);
    }
  });
  it("turns nonsense into something the model can hold", () => {
    expect(read("future=<script>&sea=lava&rain=-4")).toEqual({ choice: "today", yours: null, stress: DEFAULT_STRESS });
    expect(read("future=yours").choice).toBe("today");
    expect(read("future=yours&plan=1-2-3").choice).toBe("today");
    expect(read("future=yours&plan=NaN-0-0-0-0-0-0-0").choice).toBe("today");
    const greedy = read("future=yours&plan=90-90-80-80-999-99-100-99").yours as FuturePlan;
    expect(greedy.curbRainPct + greedy.curbWalkPct).toBeLessThanOrEqual(100);
    expect(greedy.roofGreenPct + greedy.roofWhitePct).toBeLessThanOrEqual(100);
    expect(greedy.gateFt).toBe(26);
    expect(greedy.retrofitPct).toBe(100);
  });
  it("shows today when there is no plan to show", () => {
    expect(planFor("yours", null, base)).toEqual(TODAY_PLAN);
    expect(planFor("sponge", null, base)).toEqual(FUTURES[0].plan(base));
  });
});

describe("wording", () => {
  const storm: Stress = { rainIn: 1, sea: "sandy-2050s" };
  const below = (gateFt: number, stress = storm) => evaluate(base, { ...TODAY_PLAN, gateFt }, stress).find((i) => i.id === "below-water")!;
  it("gives a range only when there is one", () => {
    expect(rangeText({ low: 42.3, high: 79.3 }, "%")).toBe("42 to 79%");
    expect(rangeText({ low: 9.96, high: 10.02 }, "%")).toBe("10%");
    expect(rangeText({ low: 2094.5, high: 2294.5 }, "GWh")).toBe("2,095 to 2,295 GWh");
  });
  it("never says a gate works without saying what happens when it does not", () => {
    expect(valueText(below(22))).toMatch(/^0, or .* if the gates fail$/);
    expect(waterSentence({ ...TODAY_PLAN, gateFt: 22 }, storm, below(22), 100)).toMatch(/If a gate fails/);
    expect(waterSentence({ ...TODAY_PLAN, gateFt: 10 }, storm, below(10), 100)).toMatch(/too low/);
    expect(waterSentence({ ...TODAY_PLAN, gateFt: 13 }, storm, below(13), 100)).toMatch(/not the high end/);
  });
  it("notices when nothing changed", () => {
    expect(sameText(below(0))).toBe("Same as today");
    expect(sameText(below(22))).toBeNull();
    expect(sameText({ ...below(0), unit: "%", low: 13.7, high: 14.3, today: { low: 13.6, high: 13.6 } })).toBe("About the same");
  });
});
