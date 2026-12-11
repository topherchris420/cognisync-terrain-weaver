import { describe, expect, it } from "vitest";
import { GI_PRACTICES, longTermCapture, retrofitCost, SQ_FT_PER_M2, stormCapture } from "./gi";
import { compareStrategies, ILLUSTRATIVE_HILLSLOPE, RESTORATION_STRATEGIES } from "./restoration";
import { curveNumberRunoffMm } from "./runoff";
import { cusum, doubleLogistic, lowerCusumPath, mulberry32, pettitt, runChangeBenchmark, syntheticSeries, VINEYARD_SHAPE } from "./changepoint";

describe("parking-lot green infrastructure", () => {
  const lot = 2700; // m², about the Flushing municipal field

  it("matches TR-55 runoff for the untouched lot", () => {
    const r = stormCapture(lot, 25.4, []);
    expect(r.baselineRunoffM3).toBeCloseTo((curveNumberRunoffMm(25.4, 98) / 1000) * lot, 9);
    expect(r.retrofitRunoffM3).toBeCloseTo(r.baselineRunoffM3, 9);
  });

  it("conserves water: captured + overflow + untreated runoff = inflow", () => {
    const r = stormCapture(lot, 40, [{ practice: "bioretention", footprintShare: 0.08, loadingRatio: 8 }]);
    const p = r.perPractice[0];
    const untreated = (r.untreatedM2 * curveNumberRunoffMm(40, 98)) / 1000;
    expect(r.retrofitRunoffM3).toBeCloseTo(untreated + (p.inflowM3 - p.capturedM3), 9);
    expect(p.capturedM3).toBeLessThanOrEqual(p.storageM3 + 1e-12);
  });

  it("captures the whole first inch when storage is large enough, and less in a big storm", () => {
    const alloc = [{ practice: "bioretention" as const, footprintShare: 0.1, loadingRatio: 9 }];
    const small = stormCapture(lot, 25.4, alloc);
    const big = stormCapture(lot, 100, alloc);
    expect(small.reductionShare).toBeCloseTo(1, 6);
    expect(big.reductionShare).toBeLessThan(small.reductionShare);
    expect(big.reductionShare).toBeGreaterThan(0);
  });

  it("caps loading ratios at the practice limit and says so", () => {
    const r = stormCapture(lot, 25.4, [{ practice: "permeable", footprintShare: 0.2, loadingRatio: 6 }]);
    expect(r.perPractice[0].contributingM2).toBeCloseTo(0.2 * lot * GI_PRACTICES.permeable.maxLoadingRatio, 9);
    expect(r.warnings.join(" ")).toMatch(/capped/);
  });

  it("refuses footprints larger than the lot", () => {
    expect(() =>
      stormCapture(lot, 25, [
        { practice: "permeable", footprintShare: 0.7, loadingRatio: 1 },
        { practice: "bioretention", footprintShare: 0.4, loadingRatio: 1 },
      ])
    ).toThrow();
  });

  it("carries storage between rainy days in the long-term run", () => {
    const alloc = [{ practice: "bioretention" as const, footprintShare: 0.05, loadingRatio: 15 }];
    const apart = longTermCapture(lot, [30, 0, 0, 0, 30], alloc);
    const together = longTermCapture(lot, [30, 30, 0, 0, 0], alloc);
    expect(together.captureShare).toBeLessThan(apart.captureShare);
    expect(apart.baselineRunoffM3).toBeCloseTo(together.baselineRunoffM3, 9);
  });

  it("converts published $/ft² to $/m² and adds trees for trenches", () => {
    expect(GI_PRACTICES.bioretention.costPerM2.central).toBeCloseTo(18 * SQ_FT_PER_M2, 6);
    const c = retrofitCost(lot, [{ practice: "tree-trench", footprintShare: 0.03, loadingRatio: 5 }]);
    expect(c.total.low).toBeGreaterThan(0.03 * lot * GI_PRACTICES["tree-trench"].costPerM2.low);
    expect(c.total.low).toBeLessThan(c.total.high);
  });
});

describe("restoration strategies", () => {
  const out = compareStrategies(50);

  it("puts the baseline at a ratio of exactly 1", () => {
    const base = out.find((o) => o.strategy === "continue")!;
    expect(base.soilLossRatio.central).toBeCloseTo(1, 12);
  });

  it("ranks more cover and contour structures as lower soil loss", () => {
    const by = Object.fromEntries(out.map((o) => [o.strategy, o]));
    expect(by.rest.soilLossRatio.central).toBeLessThan(1);
    expect(by["rest-seed"].soilLossRatio.central).toBeLessThan(by.rest.soilLossRatio.central);
    expect(by["rest-seed-contour"].soilLossRatio.central).toBeLessThan(by["rest-seed"].soilLossRatio.central);
    expect(by["rest-seed"].runoffMm.central).toBeLessThan(by.continue.runoffMm.central);
  });

  it("brackets each central estimate by its range", () => {
    for (const o of out) {
      expect(o.soilLossRatio.low).toBeLessThanOrEqual(o.soilLossRatio.central);
      expect(o.soilLossRatio.high).toBeGreaterThanOrEqual(o.soilLossRatio.central);
      expect(o.runoffMm.low).toBeLessThanOrEqual(o.runoffMm.high);
    }
  });

  it("labels the default hillslope as illustrative and every strategy with risks", () => {
    expect(ILLUSTRATIVE_HILLSLOPE.illustrative).toBe(true);
    for (const s of RESTORATION_STRATEGIES) expect(s.risks.length).toBeGreaterThan(0);
  });
});

describe("conventional change detectors", () => {
  it("are deterministic for a seed", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 5; i += 1) expect(a()).toBe(b());
  });

  it("generate a vineyard-shaped season", () => {
    expect(doubleLogistic(15, VINEYARD_SHAPE)).toBeCloseTo(VINEYARD_SHAPE.base, 2);
    expect(doubleLogistic(210, VINEYARD_SHAPE)).toBeCloseTo(VINEYARD_SHAPE.base + VINEYARD_SHAPE.amplitude, 2);
    const s = syntheticSeries({
      years: 2,
      revisitDays: 5,
      cloudLossSummer: 0,
      cloudLossWinter: 0,
      noiseSd: 0,
      shape: VINEYARD_SHAPE,
      interannualSd: 0,
      seed: 1,
    });
    expect(s.length).toBe(146);
  });

  it("Pettitt finds an obvious step", () => {
    const x = [...Array(30).fill(0), ...Array(30).fill(1)].map((v, i) => v + 0.01 * Math.sin(i));
    const r = pettitt(x)!;
    expect(r.index).toBe(29);
    expect(r.p).toBeLessThan(0.001);
  });

  it("CUSUM alarms on a sustained decline and not on noise around zero", () => {
    const rng = mulberry32(3);
    const noise = Array.from({ length: 60 }, () => (rng() - 0.5) * 0.4);
    expect(cusum(noise)).toBeNull();
    const decline = [...noise, ...Array(20).fill(-1.5)];
    expect(cusum(decline)?.direction).toBe("down");
    expect(Math.max(...lowerCusumPath(decline))).toBeGreaterThan(4);
  });

  it("benchmark holds the false-alarm rate near its calibration target", () => {
    const [c, p] = runChangeBenchmark({ series: 60, calibrationSeries: 60 });
    for (const d of [c, p]) {
      expect(d.falseAlarmRate).toBeLessThan(0.25);
      expect(d.detectionRate).toBeGreaterThan(0.5);
    }
  });
});
