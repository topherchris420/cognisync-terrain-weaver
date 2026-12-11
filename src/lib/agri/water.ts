/**
 * Seasonal crop water demand for a vineyard from reference evapotranspiration,
 * by the FAO-56 single crop coefficient method, and irrigation scenarios.
 *
 *   ETc = Kc · ET0                                   (Allen et al. 1998, eq. 56)
 *   Kc follows the FAO-56 four-stage curve (Fig. 25): constant Kc_ini, linear
 *   rise over development, constant Kc_mid, linear fall to Kc_end.
 *
 * The coefficients are FAO-56 Table 12 values for wine grapes under standard
 * (unstressed, well-managed) conditions. Real vineyards differ with row
 * spacing, canopy size, inter-row cover and deliberate deficit irrigation,
 * so every output here is a planning estimate, not a measurement of vine use.
 */

import type { FactorRange } from "./erosion";

export interface CropCoefficients {
  id: string;
  label: string;
  kcIni: number;
  kcMid: number;
  kcEnd: number;
  /** Stage lengths, days: initial, development, mid-season, late season. */
  stages: [number, number, number, number];
  /** Month and day the initial stage starts (budbreak), MM-DD. */
  start: string;
  source: string;
}

export const FAO56_WINE_GRAPES: CropCoefficients = {
  id: "fao56-wine-grapes",
  label: "Wine grapes (FAO-56)",
  kcIni: 0.3,
  kcMid: 0.7,
  kcEnd: 0.45,
  stages: [30, 60, 40, 80],
  start: "04-01",
  source:
    "Allen et al. (1998) FAO Irrigation and Drainage Paper 56: Kc from Table 12 (grapes, wine: 0.30 / 0.70 / 0.45); stage lengths from Table 11 (wine grapes, mid-latitudes, April: 30 / 60 / 40 / 80 days).",
};

/** Kc on a day counted from the start of the initial stage; null outside the season. */
export function kcOnDay(day: number, crop: CropCoefficients = FAO56_WINE_GRAPES): number | null {
  const [ini, dev, mid, late] = crop.stages;
  if (day < 0 || day >= ini + dev + mid + late) return null;
  if (day < ini) return crop.kcIni;
  if (day < ini + dev) return crop.kcIni + ((day - ini) / dev) * (crop.kcMid - crop.kcIni);
  if (day < ini + dev + mid) return crop.kcMid;
  return crop.kcMid + ((day - ini - dev - mid) / late) * (crop.kcEnd - crop.kcMid);
}

export interface DailyWeather {
  date: string;
  precipMm: number;
  et0Mm: number;
}

export interface SeasonDay {
  date: string;
  kc: number;
  et0Mm: number;
  etcMm: number;
  precipMm: number;
  cumEtcMm: number;
  cumPrecipMm: number;
}

export interface SeasonBalance {
  year: number;
  days: SeasonDay[];
  /** Days of the season with weather; a short count means a partial season. */
  coverageDays: number;
  seasonLengthDays: number;
  etcMm: number;
  precipMm: number;
  /** ETc minus in-season rain. Positive: demand exceeded rain. */
  gapMm: number;
}

/** Runs the crop curve over one calendar year's season. */
export function seasonBalance(weather: DailyWeather[], year: number, crop: CropCoefficients = FAO56_WINE_GRAPES): SeasonBalance {
  const start = Date.parse(`${year}-${crop.start}T00:00:00Z`);
  const seasonLengthDays = crop.stages.reduce((a, b) => a + b, 0);
  const days: SeasonDay[] = [];
  let cumEtc = 0;
  let cumP = 0;
  for (const w of [...weather].sort((a, b) => a.date.localeCompare(b.date))) {
    const day = Math.round((Date.parse(`${w.date}T00:00:00Z`) - start) / 86400000);
    const kc = kcOnDay(day, crop);
    if (kc === null || !Number.isFinite(w.et0Mm) || !Number.isFinite(w.precipMm)) continue;
    const etc = kc * w.et0Mm;
    cumEtc += etc;
    cumP += w.precipMm;
    days.push({ date: w.date, kc, et0Mm: w.et0Mm, etcMm: etc, precipMm: w.precipMm, cumEtcMm: cumEtc, cumPrecipMm: cumP });
  }
  return { year, days, coverageDays: days.length, seasonLengthDays, etcMm: cumEtc, precipMm: cumP, gapMm: cumEtc - cumP };
}

/** 1 mm of water over 1 ha is 10 m³. */
export const M3_PER_HA_PER_MM = 10;

export function mmToM3(depthMm: number, areaHa: number): number {
  return depthMm * M3_PER_HA_PER_MM * areaHa;
}

export interface IrrigationStrategy {
  id: "rainfed" | "deficit" | "full";
  label: string;
  /** Share of the seasonal gap supplied by irrigation. */
  shareOfGap: FactorRange;
  description: string;
}

/**
 * Irrigation strategies as shares of the seasonal ETc − rain gap. Regulated
 * deficit irrigation deliberately supplies less than full demand to control
 * vigour and berry size; the share used in practice varies by cultivar, wine
 * style and soil, so it is a wide, stated range rather than a recommendation.
 */
export const IRRIGATION_STRATEGIES: IrrigationStrategy[] = [
  { id: "rainfed", label: "Rainfed", shareOfGap: { low: 0, central: 0, high: 0 }, description: "No irrigation; vines rely on rain and soil water." },
  {
    id: "deficit",
    label: "Regulated deficit",
    shareOfGap: { low: 0.3, central: 0.5, high: 0.7 },
    description: "Supply part of the gap, typically withholding more between fruit set and veraison.",
  },
  { id: "full", label: "Full replacement", shareOfGap: { low: 1, central: 1, high: 1 }, description: "Replace the whole gap: an upper bound, rarely the goal for wine quality." },
];

export interface IrrigationEstimate {
  strategy: IrrigationStrategy["id"];
  /** Irrigation depth, mm, after allowing for stored soil water at budbreak. */
  depthMm: FactorRange;
  volumeM3: FactorRange;
}

/**
 * Irrigation depth for a strategy. Soil water stored at budbreak offsets part
 * of the gap; because it is not observed here it enters as a range
 * (`storedSoilWaterMm`), widening the answer instead of hiding the unknown.
 */
export function irrigationEstimate(
  gapMm: number,
  strategy: IrrigationStrategy,
  areaHa: number,
  storedSoilWaterMm: FactorRange = { low: 0, central: 50, high: 120 }
): IrrigationEstimate {
  const need = (stored: number) => Math.max(0, gapMm - stored);
  const depthMm: FactorRange = {
    low: need(storedSoilWaterMm.high) * strategy.shareOfGap.low,
    central: need(storedSoilWaterMm.central) * strategy.shareOfGap.central,
    high: need(storedSoilWaterMm.low) * strategy.shareOfGap.high,
  };
  return {
    strategy: strategy.id,
    depthMm,
    volumeM3: { low: mmToM3(depthMm.low, areaHa), central: mmToM3(depthMm.central, areaHa), high: mmToM3(depthMm.high, areaHa) },
  };
}
