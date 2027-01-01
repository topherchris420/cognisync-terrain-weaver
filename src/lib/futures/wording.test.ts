import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_STRESS } from "./link";
import { evaluate, FUTURES, TODAY_PLAN, type FutureId } from "./model";
import type { FuturesBaseline } from "./types";
import { moved, valueText } from "./wording";

const baseline = JSON.parse(readFileSync("public/data/futures/baseline.json", "utf8")) as FuturesBaseline;
const of = (id: FutureId) => moved(evaluate(baseline, FUTURES.find((f) => f.id === id)!.plan(baseline), DEFAULT_STRESS));
const ids = (list: Array<{ id: string }>) => list.map((i) => i.id);

describe("what a future moves", () => {
  it("keeps the comparison's order and leaves nothing out", () => {
    const sponge = of("sponge");
    expect(ids(sponge.changed)).toEqual(["planted", "canopy", "rain-kept", "cooler-roof", "ramps", "energy", "walking", "curb-left"]);
    expect(ids(sponge.same)).toEqual(["below-water", "step-free"]);
    expect(sponge.close).toEqual([]);
  });

  it("does not call a rounding difference the same as today", () => {
    expect(ids(of("machines").close)).toEqual(["canopy"]);
  });

  it("counts a gate as a change even though it can fail", () => {
    expect(ids(of("gate").changed)).toContain("below-water");
  });

  it("does not list a gate too low to hold anything back", () => {
    const low = moved(evaluate(baseline, { ...TODAY_PLAN, gateFt: 8 }, DEFAULT_STRESS));
    expect(ids(low.same)).toContain("below-water");
    expect(valueText(low.same.find((i) => i.id === "below-water")!)).toBe("298 to 332");
  });

  it("finds nothing moved today", () => {
    expect(moved(evaluate(baseline, TODAY_PLAN, DEFAULT_STRESS)).changed).toEqual([]);
  });
});
