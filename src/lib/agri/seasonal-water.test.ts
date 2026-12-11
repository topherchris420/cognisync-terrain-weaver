import { describe, expect, it } from "vitest";
import { anomalies, climatologyAt, dayOfYear, doyDistance, evaluateRules, type IndexObservation, VINEYARD_ALERT_RULES } from "./seasonal";
import {
  extraterrestrialRadiation,
  FAO56_WINE_GRAPES,
  hargreavesEt0,
  kcOnDay,
  mmToM3,
  seasonBalance,
} from "./water";
import { DEMO_EVIDENCE } from "./evidence";

/** Six seasons of a smooth vineyard curve with small, deterministic wiggles. */
function series(years: number[], dip?: { year: number; dates: string[]; delta: number }): IndexObservation[] {
  const out: IndexObservation[] = [];
  for (const y of years) {
    for (let m = 3; m <= 10; m += 1) {
      for (const d of [5, 20]) {
        const date = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        const doy = dayOfYear(date);
        const base = 0.25 + 0.4 / (1 + Math.exp(-(doy - 135) / 10)) - 0.4 / (1 + Math.exp(-(doy - 285) / 12));
        const wiggle = 0.012 * Math.sin(y * 7.1 + doy * 0.37);
        const hit = dip && dip.year === y && dip.dates.includes(date) ? dip.delta : 0;
        out.push({ date, median: base + wiggle + hit, p10: base - 0.05, p90: base + 0.05, clearFraction: 0.98 });
      }
    }
  }
  return out;
}

describe("day-of-year helpers", () => {
  it("counts from 1 January and wraps across the new year", () => {
    expect(dayOfYear("2024-01-01")).toBe(1);
    expect(dayOfYear("2024-12-31")).toBe(366);
    expect(doyDistance(2, 364)).toBe(3);
  });
});

describe("leave-one-year-out climatology", () => {
  const obs = series([2019, 2020, 2021, 2022, 2023, 2024]);

  it("never uses the evaluated year in its own baseline", () => {
    const c = climatologyAt(obs, 200, 2024)!;
    expect(c.years).not.toContain(2024);
    expect(c.years.length).toBe(5);
  });

  it("returns null when the record is too short", () => {
    expect(climatologyAt(series([2023, 2024]), 200, 2024)).toBeNull();
  });

  it("gives small |z| for ordinary years", () => {
    const zs = anomalies(obs).map((a) => a.z).filter((z): z is number => z !== null);
    expect(Math.max(...zs.map(Math.abs))).toBeLessThan(1.5);
  });
});

describe("explainable alerts", () => {
  const years = [2019, 2020, 2021, 2022, 2023, 2024];

  it("stays silent on a normal record", () => {
    expect(evaluateRules({ ndvi: series(years), ndmi: series(years) })).toEqual([]);
  });

  it("fires on two consecutive clear low observations and explains itself", () => {
    const ndvi = series(years, { year: 2024, dates: ["2024-07-05", "2024-07-20"], delta: -0.12 });
    const alerts = evaluateRules({ ndvi, ndmi: series(years) });
    expect(alerts).toHaveLength(1);
    const a = alerts[0];
    expect(a.rule).toBe("canopy-below-range");
    expect(a.start).toBe("2024-07-05");
    expect(a.end).toBe("2024-07-20");
    expect(a.evidence.every((e) => e.value < e.referenceP10 && e.z <= -1.5)).toBe(true);
    expect(a.headline).toContain("2019–2023");
    expect(a.possibleCauses).toContain("water stress");
    expect(a.possibleCauses.length).toBeGreaterThan(3);
    expect(a.cannotTell).toMatch(/not validated/);
    expect(a.confidence).toBe("low"); // only two observations
  });

  it("does not fire on a single low observation or outside the canopy season", () => {
    const single = series(years, { year: 2024, dates: ["2024-07-05"], delta: -0.15 });
    expect(evaluateRules({ ndvi: single, ndmi: series(years) })).toEqual([]);
    const winter = series(years, { year: 2024, dates: ["2024-03-05", "2024-03-20", "2024-04-05"], delta: -0.15 });
    expect(evaluateRules({ ndvi: winter, ndmi: series(years) })).toEqual([]);
  });

  it("ignores cloudy observations rather than counting them", () => {
    const ndvi = series(years, { year: 2024, dates: ["2024-07-05", "2024-07-20"], delta: -0.12 }).map((o) =>
      o.date === "2024-07-20" ? { ...o, clearFraction: 0.5 } : o
    );
    expect(evaluateRules({ ndvi, ndmi: series(years) })).toEqual([]);
  });

  it("never claims more than moderate confidence and never names a disease as the finding", () => {
    const ndvi = series(years, { year: 2024, dates: ["2024-06-20", "2024-07-05", "2024-07-20", "2024-08-05"], delta: -0.15 });
    const [a] = evaluateRules({ ndvi, ndmi: series(years) });
    expect(a.confidence).toBe("moderate");
    for (const rule of VINEYARD_ALERT_RULES) {
      expect(rule.title.toLowerCase()).not.toMatch(/disease|infect|pathogen/);
    }
  });
});

describe("FAO-56 crop water demand", () => {
  it("follows the four-stage Kc curve for wine grapes", () => {
    expect(kcOnDay(0)).toBe(0.3);
    expect(kcOnDay(29)).toBe(0.3);
    expect(kcOnDay(60)).toBeCloseTo(0.5, 9); // halfway through development
    expect(kcOnDay(100)).toBe(0.7);
    expect(kcOnDay(170)).toBeCloseTo(0.575, 9); // halfway through late season
    expect(kcOnDay(210)).toBeNull();
    expect(FAO56_WINE_GRAPES.stages.reduce((a, b) => a + b, 0)).toBe(210);
  });

  it("integrates ETc and rain over the season", () => {
    const weather = [];
    for (let d = 0; d < 365; d += 1) {
      const date = new Date(Date.UTC(2024, 0, 1 + d)).toISOString().slice(0, 10);
      weather.push({ date, precipMm: 1, et0Mm: 4 });
    }
    const s = seasonBalance(weather, 2024);
    expect(s.coverageDays).toBe(210);
    const meanKc = (30 * 0.3 + 60 * 0.5 + 40 * 0.7 + 80 * 0.575) / 210;
    expect(s.etcMm).toBeCloseTo(4 * 210 * meanKc, 0);
    expect(s.precipMm).toBe(210);
    expect(s.gapMm).toBeCloseTo(s.etcMm - 210, 9);
  });

  it("converts depth to volume", () => {
    expect(mmToM3(1, 1)).toBe(10);
    expect(mmToM3(150, 41.3)).toBeCloseTo(61950, 6);
  });
});

describe("temperature-based reference ET", () => {
  it("reproduces FAO-56 Example 8: Ra at 20°S on 3 September is 32.2 MJ m⁻² day⁻¹", () => {
    expect(extraterrestrialRadiation(-20, 246)).toBeCloseTo(32.2, 1);
  });

  it("gives plausible midsummer and midwinter values at the vineyard latitude", () => {
    const summer = hargreavesEt0(31, 17, 41.88, 196);
    const winter = hargreavesEt0(6, -1, 41.88, 15);
    expect(summer).toBeGreaterThan(4);
    expect(summer).toBeLessThan(7.5);
    expect(winter).toBeLessThan(1.5);
    expect(hargreavesEt0(NaN, 10, 41.88, 100)).toBeNaN();
  });
});

describe("evidence labels", () => {
  it("map onto the shared evidence hierarchy", () => {
    expect(DEMO_EVIDENCE.satellite.status).toBe("measured");
    expect(DEMO_EVIDENCE.hypothetical.status).toBe("counterfactual");
    expect(DEMO_EVIDENCE.illustrative.status).toBe("illustrative");
  });
});
