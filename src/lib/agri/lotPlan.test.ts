import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { besideArrow, lotPlan } from "./lotPlan";

const site = JSON.parse(readFileSync("public/data/demos/flushing-parking-field.json", "utf8")).data.site;

describe("schematic lot plan", () => {
  const plan = lotPlan(site.ring);
  const area = Math.abs(plan.outline.slice(1).reduce((s, [x, y], i) => s + plan.outline[i][0] * y - x * plan.outline[i][1], 0)) / 2;

  it("draws the outline at the area the model uses", () => {
    expect(Math.abs(area / site.areaM2 - 1)).toBeLessThan(0.005);
  });

  it("gives a rectangle's practices their true share", () => {
    const d = 1 / ((Math.PI / 180) * 6378137);
    const box = lotPlan([[0, 0], [60 * d, 0], [60 * d, 40 * d], [0, 40 * d], [0, 0]]);
    expect((box.sideStrip(0.1).depthM * 60) / 2400).toBeCloseTo(0.1, 1);
    expect((2 * box.centralBand(0.3).halfM * 60) / 2400).toBeCloseTo(0.3, 1);
  });

  it("puts the garden on the low side, and keeps its share", () => {
    const d = 1 / ((Math.PI / 180) * 6378137);
    const ring: Array<[number, number]> = [[0, 0], [60 * d, 0], [60 * d, 40 * d], [0, 40 * d], [0, 0]];
    // y runs south, so the north side is at -40.
    for (const [bearing, cx, cy] of [[0, 30, -40], [180, 30, 0], [90, 60, -20], [270, 0, -20]]) {
      const strip = lotPlan(ring, bearing).sideStrip(0.1);
      expect(strip.cx).toBeCloseTo(cx, 3);
      expect(strip.cy).toBeCloseTo(cy, 3);
      expect((strip.depthM * (bearing % 180 ? 40 : 60)) / 2400).toBeCloseTo(0.1, 1);
    }
  });

  it("letters an arrow beside its shaft, whichever way it points", () => {
    for (let bearing = 0; bearing < 360; bearing += 15) {
      const { x, y } = besideArrow(bearing, 10, 0);
      const [dx, dy] = [Math.sin((bearing * Math.PI) / 180), -Math.cos((bearing * Math.PI) / 180)];
      expect(Math.abs(x * dy - y * dx)).toBeGreaterThan(8);
    }
  });

  it("grows with the share", () => {
    expect(plan.sideStrip(0.06).depthM).toBeGreaterThan(0);
    expect(plan.sideStrip(0.12).depthM).toBeGreaterThan(plan.sideStrip(0.06).depthM);
    expect(plan.centralBand(0.5).halfM).toBeGreaterThan(plan.centralBand(0.3).halfM);
  });
});
