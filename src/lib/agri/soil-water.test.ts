import { describe, expect, it } from "vitest";
import { FAO56_WINE_GRAPES, VINEYARD_RAIN_SCENARIO_MULTIPLIERS, soilWaterBalance, waterScenarios, type DailyWeather } from "./water";

/** A season of weather from a per-day function, 1 Jan–31 Dec. */
function year(f: (doy: number, date: string) => { p: number; et0: number }, y = 2023): DailyWeather[] {
  const out: DailyWeather[] = [];
  for (let d = 0; d < 365; d += 1) {
    const date = new Date(Date.UTC(y, 0, 1 + d)).toISOString().slice(0, 10);
    const { p, et0 } = f(d + 1, date);
    out.push({ date, precipMm: p, et0Mm: et0 });
  }
  return out;
}

/** Deterministic pseudo-random rain, so the tests are reproducible. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe("FAO-56 root-zone water balance", () => {
  it("depletes at ETc with no rain and starts stress once readily available water is used", () => {
    // Kc_ini 0.3 × ET0 5 = 1.5 mm/day; TAW 100 mm, p 0.45 → RAW 45 mm → 30 days.
    const b = soilWaterBalance(year(() => ({ p: 0, et0: 5 })), 2023, { tawMm: 100, p: 0.45, initialDepletionMm: 0 }, { kind: "none" });
    expect(b.rawMm).toBeCloseTo(45, 9);
    expect(b.days[29].depletionMm).toBeCloseTo(45, 9);
    expect(b.days[29].ks).toBe(1);
    expect(b.days[30].ks).toBe(1); // Dr at the start of day 31 is exactly RAW
    expect(b.days[31].ks).toBeLessThan(1);
    expect(b.firstStressDate).toBe("2023-05-02");
    expect(b.etaMm).toBeLessThan(b.etcMm);
    // Depletion can approach but never pass TAW: Ks → 0 as the profile empties.
    expect(Math.max(...b.days.map((d) => d.depletionMm))).toBeLessThanOrEqual(100 + 1e-9);
  });

  it("conserves water under every irrigation policy", () => {
    const r = rng(7);
    const weather = year(() => ({ p: r() < 0.25 ? r() * 40 : 0, et0: 2 + r() * 5 }));
    for (const policy of [{ kind: "none" }, { kind: "refill" }, { kind: "share-of-etc", share: 0.5 }] as const) {
      const zone = { tawMm: 150, p: 0.45, initialDepletionMm: 30 };
      const b = soilWaterBalance(weather, 2023, zone, policy, { runoffCn: 85 });
      const last = b.days[b.days.length - 1];
      // FAO-56 eq. 85 summed over the season.
      const lhs = last.depletionMm - zone.initialDepletionMm;
      const rhs = b.etaMm + b.drainageMm - (b.precipMm - b.runoffMm) - b.irrigationMm;
      expect(lhs).toBeCloseTo(rhs, 6);
      for (const d of b.days) {
        expect(d.depletionMm).toBeGreaterThanOrEqual(-1e-9);
        expect(d.drainageMm).toBeGreaterThanOrEqual(0);
        expect(d.etaMm).toBeLessThanOrEqual(d.etcMm + 1e-9);
      }
    }
  });

  it("refilling at the readily-available threshold keeps the vines unstressed", () => {
    const b = soilWaterBalance(year(() => ({ p: 0, et0: 5 })), 2023, { tawMm: 100, p: 0.45, initialDepletionMm: 0 }, { kind: "refill" });
    expect(b.stressDays).toBe(0);
    expect(b.etaMm).toBeCloseTo(b.etcMm, 6);
    expect(b.irrigationMm).toBeGreaterThan(0);
  });

  it("needs irrigation even when season rain exceeds season demand, if the rain comes early", () => {
    // 600 mm in April (more than the ~470 mm the crop uses all season), then a dry summer.
    const weather = year((doy) => ({ p: doy >= 91 && doy < 121 ? 20 : 0, et0: doy > 150 && doy < 250 ? 6 : 3 }));
    const rainfed = soilWaterBalance(weather, 2023, { tawMm: 150, p: 0.45, initialDepletionMm: 0 }, { kind: "none" });
    expect(rainfed.precipMm).toBeGreaterThan(rainfed.etcMm);
    expect(rainfed.drainageMm).toBeGreaterThan(400);
    expect(rainfed.stressDays).toBeGreaterThan(30);
    const refill = soilWaterBalance(weather, 2023, { tawMm: 150, p: 0.45, initialDepletionMm: 0 }, { kind: "refill" });
    expect(refill.irrigationMm).toBeGreaterThan(100);
  });

  it("deficit irrigation sits between rainfed and refill", () => {
    const weather = year((doy) => ({ p: doy % 17 === 0 ? 12 : 0, et0: 5 }));
    const zone = { tawMm: 120, p: 0.45, initialDepletionMm: 20 };
    const none = soilWaterBalance(weather, 2023, zone, { kind: "none" });
    const half = soilWaterBalance(weather, 2023, zone, { kind: "share-of-etc", share: 0.5 });
    const full = soilWaterBalance(weather, 2023, zone, { kind: "refill" });
    expect(half.irrigationMm).toBeGreaterThan(0);
    expect(half.irrigationMm).toBeLessThan(full.irrigationMm);
    expect(half.stressDays).toBeLessThan(none.stressDays);
    expect(half.stressDays).toBeGreaterThan(full.stressDays);
    expect(half.etaMm).toBeGreaterThan(none.etaMm);
  });

  it("removes TR-55 runoff before rain reaches the root zone", () => {
    const weather = year((doy) => ({ p: doy === 100 ? 80 : 0, et0: 3 }));
    const b = soilWaterBalance(weather, 2023, { tawMm: 150, p: 0.45, initialDepletionMm: 100 }, { kind: "none" }, { runoffCn: 85 });
    // CN 85 → S = 44.8 mm; Q(80 mm) = (80 − 8.96)² / (80 + 35.84) ≈ 43.6 mm.
    expect(b.runoffMm).toBeCloseTo(43.56, 1);
  });

  it("orders scenarios from least to most irrigation and keeps the central inside", () => {
    const r = rng(11);
    const weather = year((doy) => ({ p: r() < (doy > 150 && doy < 250 ? 0.1 : 0.3) ? r() * 25 : 0, et0: doy > 150 && doy < 250 ? 5.5 : 2.5 }));
    const s = waterScenarios(weather, 2023, {
      tawPerMetreMm: { low: 130, central: 155, high: 180 },
      rootDepthM: { low: 0.6, central: 1.0, high: 1.5 },
      rainScale: VINEYARD_RAIN_SCENARIO_MULTIPLIERS,
      strategy: "deficit",
    });
    expect(s.wettest.irrigationMm).toBeLessThanOrEqual(s.central.irrigationMm);
    expect(s.central.irrigationMm).toBeLessThanOrEqual(s.driest.irrigationMm);
    expect(s.rainScales).toEqual({ wettest: 1.25, central: 1, driest: 0.75 });
    const observedReanalysis = soilWaterBalance(weather, 2023, s.zones.central, { kind: "none" });
    expect(s.rainfed.central).toEqual(observedReanalysis);
    expect(s.rainfed.central.irrigationMm).toBe(0);
    expect(s.zones.driest.tawMm).toBeCloseTo(78, 9);
    expect(s.zones.wettest.tawMm).toBeCloseTo(270, 9);
  });

  it("uses the FAO-56 wine-grape season", () => {
    const b = soilWaterBalance(year(() => ({ p: 0, et0: 4 })), 2023, { tawMm: 150, p: 0.45, initialDepletionMm: 0 }, { kind: "none" });
    expect(b.days[0].date).toBe("2023-04-01");
    expect(b.days.length).toBe(FAO56_WINE_GRAPES.stages.reduce((a, c) => a + c, 0));
  });
});
