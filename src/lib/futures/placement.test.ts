import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { FUTURES, TODAY_PLAN } from "./model";
import { alongLine, lineLength, placePlan, ringArea, takeShare } from "./placement";
import { testBaseline } from "./testBaseline";
import type { FuturesScene } from "./types";

const scene = JSON.parse(readFileSync(resolve(__dirname, "../../../public/data/futures/scene.json"), "utf8")) as FuturesScene;
const curbWeight = (i: number) => lineLength(scene.streets[i][4]) * scene.streets[i][2];
const allCurb = scene.streets.reduce((sum, s, i) => sum + (s[0] ? curbWeight(i) : 0), 0);

describe("takeShare", () => {
  const items = [3, 0, 2, 1].map((rank, index) => ({ index, rank, weight: 10 }));
  it("follows the shuffled order from either end", () => {
    expect(takeShare(items, 50)).toEqual([1, 3]);
    expect(takeShare(items, 50, true)).toEqual([0, 2]);
    expect(takeShare(items, 0)).toEqual([]);
    expect(takeShare(items, 100)).toHaveLength(4);
  });
});

describe("placePlan", () => {
  it("draws nothing for today", () => {
    expect(placePlan(scene, TODAY_PLAN)).toEqual({ rain: [], walk: [], planted: [], white: [], quiet: [], stations: [] });
  });
  it("draws close to the share the numbers use, inside the neighborhood only", () => {
    for (const future of FUTURES) {
      const plan = future.plan(testBaseline());
      const placed = placePlan(scene, plan);
      const share = (100 * placed.rain.reduce((s, i) => s + curbWeight(i), 0)) / allCurb;
      expect(Math.abs(share - plan.curbRainPct), future.id).toBeLessThan(1.5);
      for (const i of [...placed.planted, ...placed.white, ...placed.quiet]) expect(scene.buildings[i][0] & 1).toBe(1);
      for (const i of [...placed.rain, ...placed.walk]) expect(scene.streets[i][0]).toBe(1);
      expect(placed.planted.filter((i) => placed.white.includes(i))).toEqual([]);
      expect(placed.rain.filter((i) => placed.walk.includes(i))).toEqual([]);
    }
  });
  it("only adds when a share goes up", () => {
    const at = (pct: number) => new Set(placePlan(scene, { ...TODAY_PLAN, curbRainPct: pct, roofGreenPct: pct }).rain);
    for (const i of at(30)) expect(at(60).has(i)).toBe(true);
  });
});

describe("geometry", () => {
  it("measures and walks lines", () => {
    expect(ringArea([0, 0, 2, 0, 2, 3, 0, 3, 0, 0])).toBe(6);
    expect(lineLength([0, 0, 3, 4, 3, 10])).toBe(11);
    expect(alongLine([0, 0, 10, 0], 5, 1)).toEqual([[2.5, 1], [7.5, 1]]);
    expect(alongLine([0, 0, 3, 0, 3, 0, 10, 0], 5, 0).map(([x]) => x)).toEqual([2.5, 7.5]);
  });
});
