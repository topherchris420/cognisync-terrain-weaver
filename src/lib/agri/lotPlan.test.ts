import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lotPlan } from "./lotPlan";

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

  it("grows with the share", () => {
    expect(plan.sideStrip(0.06).depthM).toBeGreaterThan(0);
    expect(plan.sideStrip(0.12).depthM).toBeGreaterThan(plan.sideStrip(0.06).depthM);
    expect(plan.centralBand(0.5).halfM).toBeGreaterThan(plan.centralBand(0.3).halfM);
  });
});
