import { describe, expect, it } from "vitest";
import { asInputs, EXAMPLE, rainfall, readDesign } from "./design";
import { sizeTreatment, sizeUnderdrains } from "./sizing";
import { route } from "./route";

describe("Treatment sizing", () => {
  it("empties both full cells within the recovery goal without taking soil credit", () => {
    const design = { ...EXAMPLE, availablePct: 0 };
    const blocked = route(design, 49872, [1]);
    expect(blocked.cells.every((c) => c.emptyAfterMin === null)).toBe(true);
    const trial = sizeUnderdrains(blocked)!;
    expect(trial.patch).toEqual({ gardenDrain: "0.019", pavingDrain: "0.035" });
    expect(trial.combined).toBeCloseTo(0.054);
    const change = readDesign({ ...asInputs(design), ...trial.patch }, 49872).design!;
    const tested = route(change, 49872, [1]);
    for (const c of tested.cells) {
      expect(c.endOfRain).toBeCloseTo(c.capacity);
      expect(c.emptyAfterMin).toBe(Math.ceil(c.capacity / (60 * c.underdrainCfs)));
      expect(c.emptyAfterMin).toBeLessThanOrEqual(48 * 60);
      expect(c.stored).toBe(0);
    }
    expect(tested.infiltrated).toBe(0);
    expect(tested.remaining).toBe(0);
    expect(tested.out + tested.spill).toBeCloseTo(tested.inflow + tested.initial);
    expect(sizeUnderdrains(tested)?.patch).toBeNull();
  });
  it("withholds simultaneous releases beyond the pipe or outfall and omits inactive cells", () => {
    for (const restriction of [{ outfallCfs: 0.05 }, { slopePct: 0 }]) {
      const run = route({ ...EXAMPLE, ...restriction }, 49872, [0]);
      expect(sizeUnderdrains(run)).toMatchObject({ fits: false, patch: null });
    }
    const single = { ...EXAMPLE, gardenPct: 0, gardenRunon: 0 };
    expect(sizeUnderdrains(route(single, 49872, [0]))?.patch).toEqual({ pavingDrain: "0.035" });
    expect(sizeUnderdrains(route({ ...single, pavingPct: 0, pavingRunon: 0 }, 49872, [0]))).toBeNull();
  });
  it("keeps the tributary area fixed, replaces asphalt, and actually captures all inflow", () => {
    for (const [index, cell] of (["garden", "paving"] as const).entries()) {
      const sizing = sizeTreatment(EXAMPLE, cell, 4, 50000)!;
      expect(sizing.areaPatch).toBeTruthy();
      expect(sizing.targetDepth).toBeTruthy();
      for (const patch of [sizing.areaPatch, sizing.targetDepth]) {
        const next = readDesign({ ...asInputs(EXAMPLE), ...patch }, 50000).design!;
        const trial = route(next, 50000, rainfall(4, 120, "burst"));
        expect(trial.cells[index].overflow).toBeCloseTo(0, 6);
        expect(trial.cells[index].footprint + trial.cells[index].connected).toBeCloseTo(50000 * (index ? 0.65 : 0.35), 6);
      }
      const closed = route(EXAMPLE, 50000, rainfall(4, 120, "uniform"));
      expect(sizing.needFt3).toBeCloseTo(closed.cells[index].overflow, 6);
    }
  });
  it("never proposes using the other drainage area, overlapping the pool, or relying on full storage", () => {
    expect(sizeTreatment({ ...EXAMPLE, availablePct: 0 }, "garden", 4, 50000)).toMatchObject({ storageIn: null, areaPatch: null, targetDepth: null });
    expect(sizeTreatment({ ...EXAMPLE, availablePct: 50 }, "paving", 4, 50000)?.proposedPct).toBeNull();
    const blocked = sizeTreatment({ ...EXAMPLE, poolPct: 60 }, "paving", 4, 50000)!;
    expect(blocked.fits).toBe(false);
    expect(blocked.areaPatch).toBeNull();
    expect(sizeTreatment(EXAMPLE, "paving", 1, 50000)).toMatchObject({ needFt3: 0, areaPatch: null, targetDepth: null });
  });
  it("respects reference loading limits and handles complete bypass", () => {
    expect(sizeTreatment({ ...EXAMPLE, gardenPct: 1 }, "garden", 0.1, 50000)?.proposedPct).toBe(1.875);
    expect(sizeTreatment({ ...EXAMPLE, capturePct: 0 }, "garden", 1, 50000)?.needFt3).toBe(0);
    expect(sizeTreatment({ ...EXAMPLE, pavingDepth: 4 }, "paving", 4, 50000)?.proposedPct).toBe(65);
    expect(sizeTreatment({ ...EXAMPLE, gardenPct: 0, gardenRunon: 0 }, "garden", 4, 50000)).toBeNull();
  });
});
