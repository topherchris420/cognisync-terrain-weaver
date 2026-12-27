import { describe, expect, it } from "vitest";
import { asInputs, EXAMPLE, readDesign } from "./design";
import { lowPoint } from "./pool";
import { compare, NO_CREDIT, route } from "./route";

const base = { ...EXAMPLE, poolPct: 20, crestIn: 6, alertIn: 3, standingIn: 3 };

describe("Surveyed ponding geometry", () => {
  it("integrates widening water surfaces and recovers the original elevation", () => {
    // At the crest 2,400 ft² × 6 inches = 1,200 ft³ with vertical sides.
    const flat = lowPoint(base, 12_000);
    expect(flat.initial).toBe(600);
    expect(flat.crest).toBe(1200);
    const wedge = lowPoint({ ...base, poolBasePct: 0 }, 12_000);
    expect(wedge.initial).toBe(150);
    expect(wedge.crest).toBe(600);
    for (const poolBasePct of [0, 0.001, 10, 50, 99.999999, 100]) {
      const pool = lowPoint({ ...base, poolBasePct }, 12_000);
      for (const depth of [0, 0.00001, 0.5, 3, 5.999, 6]) expect(pool.depthAt(pool.volumeAt(depth))).toBeCloseTo(depth, 10);
      expect(pool.depthAt(pool.crest + 1)).toBe(6);
    }
  });

  it("allocates initial water once and flags a threshold already reached at minute zero", () => {
    const all = compare({ ...base, poolBasePct: 0 }, 12_000, [0, 0, 0, 0, 0], NO_CREDIT);
    for (const r of [all.proposal, all.asphalt]) {
      expect(r.series[0]).toMatchObject({ storedFt3: 0, depthIn: 3 });
      expect(r.initial).toBe(150);
      expect(r.firstPondMin).toBe(0);
      expect(r.firstAlertMin).toBe(0);
      expect(r.peakMin).toBe(0);
      expect(r.clearMin).toBe(2);
      expect(r.inflow).toBe(0);
      expect(r.out).toBe(150);
      expect(r.remaining).toBe(0);
    }
    const closed = all.stress[1].run;
    expect(closed.pool).toBe(150);
    expect(closed.aboveMin).toBe(5 + 72 * 60);
    expect(closed.stillAbove).toBe(true);
    expect(closed.clearMin).toBeNull();
  });

  it("accounts for both initial pool and treatment water when sizing detention", () => {
    const d = { ...base, poolBasePct: 50, standingIn: 5, outfallCfs: 0, availablePct: 0 };
    const r = route(d, 12_000, [1, 1, 1]);
    expect(r.initial).toBeCloseTo(r.series[0].storedFt3 + r.initialPool);
    expect(r.initial + r.inflow).toBeCloseTo(r.spill + r.remaining);
    expect(r.extraToContainFt3).toBeCloseTo(r.spill);
    expect(r.extraDetentionFt3).toBeCloseTo(r.spill + r.crestVolume - r.threshold);
    expect(r.extraDetentionFt3).toBeGreaterThan(r.extraToContainFt3);
    expect(readDesign(asInputs({ ...d, standingIn: 7 }), 12_000).errors.standingIn).toMatch(/exceed/);
  });
});
