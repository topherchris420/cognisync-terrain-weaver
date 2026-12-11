import { describe, expect, it } from "vitest";
import { circularMeanDeg, compassLabel, geographicCellSizeM, hornSlopeAspect, rusleL, rusleS } from "./terrain";
import { lsFactor } from "./erosion";

function plane(rows: number, cols: number, dx: number, dy: number, gx: number, gy: number) {
  // gx: rise per metre eastward; gy: rise per metre northward. Row 0 is north.
  const values = new Float64Array(rows * cols);
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) values[r * cols + c] = 100 + gx * c * dx + gy * (rows - 1 - r) * dy;
  return { values, rows, cols, dx, dy };
}

describe("geodesic cell size", () => {
  it("gives ~30.9 m for one arc-second of latitude and shrinks east–west with latitude", () => {
    const eq = geographicCellSizeM(0, 1 / 3600, 1 / 3600);
    expect(eq.dy).toBeCloseTo(30.715, 2);
    expect(eq.dx).toBeCloseTo(30.922, 2);
    const k = geographicCellSizeM(41.88, 1 / 3600, 1 / 3600);
    expect(k.dx / k.dy).toBeCloseTo(Math.cos((41.88 * Math.PI) / 180) * 1.0047, 2);
  });
});

describe("Horn slope and aspect", () => {
  it("recovers the slope of a tilted plane regardless of cell shape", () => {
    for (const [dx, dy] of [
      [30, 30],
      [23, 31],
    ]) {
      const g = plane(7, 9, dx, dy, 0.1, 0); // rises 10% eastward
      const { slopeDeg, aspectDeg } = hornSlopeAspect(g);
      const mid = 3 * 9 + 4;
      expect(slopeDeg[mid]).toBeCloseTo((Math.atan(0.1) * 180) / Math.PI, 9);
      expect(aspectDeg[mid]).toBeCloseTo(270, 9); // faces (drains) west
    }
  });

  it("measures aspect clockwise from north as the downslope direction", () => {
    const southFacing = hornSlopeAspect(plane(5, 5, 30, 30, 0, 0.2)); // rises northward
    expect(southFacing.aspectDeg[12]).toBeCloseTo(180, 9);
    const northEast = hornSlopeAspect(plane(5, 5, 30, 30, -0.1, -0.1));
    expect(northEast.aspectDeg[12]).toBeCloseTo(45, 9);
    expect(compassLabel(45)).toBe("north-east");
    expect(compassLabel(359)).toBe("north");
  });

  it("returns NaN where a neighbour is missing", () => {
    const g = plane(5, 5, 30, 30, 0.1, 0);
    g.values[6] = NaN;
    const { slopeDeg } = hornSlopeAspect(g);
    expect(slopeDeg[12]).toBeNaN();
  });
});

describe("RUSLE topographic factors", () => {
  it("matches McCool et al. (1987) S on both sides of 9%", () => {
    const theta = (pct: number) => (Math.atan(pct / 100) * 180) / Math.PI;
    expect(rusleS(theta(5))).toBeCloseTo(10.8 * Math.sin(Math.atan(0.05)) + 0.03, 9);
    expect(rusleS(theta(20))).toBeCloseTo(16.8 * Math.sin(Math.atan(0.2)) - 0.5, 9);
  });

  it("is 1.0 for the unit plot (22.13 m at 9%)", () => {
    const theta = (Math.atan(0.09) * 180) / Math.PI;
    expect(lsFactor(theta, 22.13)).toBeCloseTo(1, 1);
    expect(rusleL(22.13, theta)).toBeCloseTo(1, 9);
    expect(rusleL(50, 0)).toBe(1);
  });
});

describe("circular mean", () => {
  it("averages across north correctly", () => {
    expect(circularMeanDeg([350, 10])).toBeCloseTo(0, 9);
    expect(circularMeanDeg([80, 100, NaN])).toBeCloseTo(90, 9);
  });
});
