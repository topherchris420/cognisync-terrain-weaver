import { describe, expect, it } from "vitest";
import { SQ_FT_PER_M2 } from "@/lib/agri/gi";
import { halfStreetLot, halfStreetStorm } from "@/lib/city/halfStreet";
import { asInputs, depthIn, EXAMPLE, KEYS, rainfall, readDesign, type Design } from "./design";
import { compare, NO_CREDIT, pipeCapacityCfs, route } from "./route";

const area = halfStreetLot.site.areaM2 * SQ_FT_PER_M2;
const storm = rainfall(4, 120, "burst");
const bare = { ...EXAMPLE, gardenPct: 0, gardenRunon: 0, pavingPct: 0, pavingRunon: 0 };
const close = (value: number, target: number) => expect(value).toBeCloseTo(target, 5);

describe("Drainage design and flood routing", () => {
  it.each([0, 25, 50, 100])("reproduces Half Street with %i%% storage available, including separate overflows", (availablePct) => {
    for (const depth of ["central", "low"] as const) {
      const model = route({ ...EXAMPLE, availablePct, gardenDepth: depthIn("garden", depth), pavingDepth: depthIn("paving", depth) }, area, storm);
      const screen = halfStreetStorm(4, availablePct, depth);
      expect(model.pondInflow).toBeCloseTo(screen.overflowFt3, 2);
      expect(model.cells[0].overflow).toBeCloseTo(screen.gardenOverflowFt3, 2);
      expect(model.cells[1].overflow).toBeCloseTo(screen.pavingOverflowFt3, 2);
      close(model.inflow, screen.inflowFt3);
      close(model.initial + model.inflow, model.out + model.spill + model.remaining);
    }
  });

  it("matches a hand calculation for a closed low point at a known time and spill elevation", () => {
    const d = { ...bare, outfallCfs: 0, poolPct: 20, alertIn: 1, crestIn: 2 };
    const model = route(d, 12_000, [0.05, 0.5, 0.45]);
    // CN 98, P=1 inch. Asphalt depth Q=(P-.2S)^2/(P+.8S), S=1000/98-10.
    const s = 1000 / 98 - 10;
    const total = (1000 * (1 - 0.2 * s) ** 2) / (1 + 0.8 * s);
    close(model.inflow, total);
    close(model.pool, 400);
    close(model.spill, total - 400);
    close(model.extraDetentionFt3, total - 200);
    expect(model.firstAlertMin).toBe(2);
    expect(model.firstSpillMin).toBe(3);
    expect(model.peakMin).toBe(3);
    expect(model.clearMin).toBeNull();
    expect(model.aboveMin).toBe(2 + 72 * 60);
  });

  it("treats a burst differently from a steady storm with the same runoff depth", () => {
    const steady = route(bare, area, rainfall(4, 120, "uniform"));
    const burst = route(bare, area, storm);
    close(steady.inflow, burst.inflow);
    expect(burst.peakDemandCfs).toBeGreaterThan(steady.peakDemandCfs);
    expect(burst.spill).toBeGreaterThan(steady.spill);
    expect(burst.clearMin).toBeGreaterThan(120);
    expect(burst.peakOutCfs).toBeCloseTo(1.5);
  });

  it("sizes a circular pipe, with inlet and receiving-system limits independent", () => {
    close(pipeCapacityCfs(12, 1, 0.013), (((1.486 / 0.013) * Math.PI) / 4) * 0.25 ** (2 / 3) * 0.1);
    const flat = route({ ...EXAMPLE, slopePct: 0 }, area, storm);
    expect(flat.pipeSizeIn).toBeNull();
    expect(flat.out).toBe(0);
    const blocked = route({ ...EXAMPLE, blockedPct: 100 }, area, storm);
    expect(blocked.requiredInletCfs).toBeNull();
    expect(blocked.out).toBe(0);
    const downstream = route({ ...EXAMPLE, outfallCfs: 0.02, pavingDrain: 0.02, gardenDrain: 0.8 }, area, storm);
    expect(downstream.peakOutCfs).toBeCloseTo(0.02);
    expect(downstream.cells.every((c) => c.released > 0)).toBe(true);
    const peaks = route(EXAMPLE, area, storm);
    const sized = route(
      { ...EXAMPLE, inletCfs: peaks.requiredInletCfs!, diameterIn: peaks.pipeSizeIn!, outfallCfs: peaks.peakDemandCfs },
      area,
      storm
    );
    expect(sized.peakDepthIn).toBe(0);
  });

  it("accounts for initial water separately from new rain, with a finite recovery horizon", () => {
    const zero = route({ ...EXAMPLE, availablePct: 0 }, area, [0], { garden: 0.2, paving: 0 });
    expect(zero.inflow).toBe(0);
    close(zero.initial, zero.infiltrated + zero.remaining);
    close(zero.infiltrated, zero.cells[0].capacity);
    expect(zero.firstPondMin).toBeNull();
    const all = compare(EXAMPLE, area, storm, { garden: 0.75, paving: 0.2 });
    expect(all.asphalt.infiltrated).toBe(0);
    expect(all.proposal.infiltrated).toBeGreaterThan(0);
    expect(all.stress[3].run.infiltrated).toBe(0);
    expect(all.stress[1].run.out).toBe(0);
    expect(all.proposal.spill).toBeLessThan(all.asphalt.spill);
  });

  it("conserves water with partially connected asphalt, competing underdrains and changing storms", () => {
    for (let i = 1; i <= 45; i++) {
      const d: Design = {
        ...EXAMPLE,
        gardenRunon: i / 2,
        capturePct: 2 * i,
        availablePct: 100 - 2 * i,
        gardenDrain: i / 100,
        pavingDrain: 0.05,
        outfallCfs: i / 60,
      };
      const rain = rainfall(i / 5, i * 7, i % 2 ? "burst" : "uniform");
      const r = route(d, area, rain, { garden: i / 10, paving: 0.005 });
      close(r.initial + r.inflow, r.remaining + r.spill + r.out + r.infiltrated);
      close(r.inflow, r.bypass + r.cells.reduce((sum, c) => sum + c.inflow, 0));
      for (const c of r.cells) {
        close(c.initial + c.inflow, c.overflow + c.stored + c.infiltrated + c.released);
        expect(c.peakStored).toBeLessThanOrEqual(c.capacity);
      }
      expect(r.series.every((s) => s.pipeCfs <= r.systemCfs + 1e-9 && s.depthIn >= 0 && s.depthIn <= d.crestIn + 1e-9)).toBe(true);
    }
  });

  it("withholds results for ambiguous fields, double counting, impossible stages and missing data", () => {
    for (const key of KEYS) {
      for (const v of ["", " ", "1e1", "NaN", "0x1", "-2", "2 ft"]) {
        expect(readDesign({ ...asInputs(EXAMPLE), [key]: v }, area).design).toBeNull();
      }
    }
    for (const patch of [{ gardenPct: 8 }, { pavingPct: 0 }, { poolPct: 80 }, { alertIn: 8 }, { durationMin: 10.5 }])
      expect(() => route({ ...EXAMPLE, ...patch }, area, storm)).toThrow(RangeError);
    for (const rain of [[], [0, NaN], [-1], [26], Array(2000)]) expect(() => route(EXAMPLE, area, rain)).toThrow(RangeError);
    expect(() => route(EXAMPLE, area, storm, { ...NO_CREDIT, paving: Infinity })).toThrow(RangeError);
    expect(() => rainfall(1, Infinity, "uniform")).toThrow(RangeError);
  });
});
