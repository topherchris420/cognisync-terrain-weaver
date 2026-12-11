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
import { curveNumber, curveNumberRunoffMm } from "./runoff";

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
  description: string;
}

/**
 * Irrigation strategies, run through the daily root-zone balance below.
 * Regulated deficit irrigation deliberately supplies less than full demand to
 * control vigour and berry size. The share of demand is a grower's choice that
 * varies with cultivar, wine style and soil; 50 % is an example, not advice.
 */
export const DEFICIT_SHARE_OF_ETC = 0.5;

export const IRRIGATION_STRATEGIES: IrrigationStrategy[] = [
  { id: "rainfed", label: "Rainfed", description: "No irrigation; vines rely on rain and soil water." },
  {
    id: "deficit",
    label: "Regulated deficit",
    description: "Once easily available soil water is used, supply half of vine demand. The share is the grower's choice.",
  },
  { id: "full", label: "Full replacement", description: "Refill the root zone whenever easily available water is used: an upper bound, rarely the goal for wine quality." },
];

/**
 * FAO-56 Table 22: soil water depletion fraction for no stress, grapes (wine).
 * FAO-56 also lists a maximum effective rooting depth of 1–2 m for wine grapes.
 */
export const FAO56_WINE_GRAPE_DEPLETION_P = 0.45;

/**
 * Plant-available water for a clay-loam topsoil, mm per metre of soil.
 * FAO-56 Table 19 has no clay-loam row; its loam and silty-clay-loam rows
 * (θFC − θWP of 0.13–0.18 m³/m³) bracket it.
 */
export const CLAY_LOAM_TAW_MM_PER_M: FactorRange = { low: 130, central: 155, high: 180 };

/**
 * Effective rooting depth, m. FAO-56 Table 22 lists 1–2 m for wine grapes;
 * young vines and shallow or stony soils use less, so the low end sits below it.
 * Not observed for any real block here.
 */
export const VINE_ROOT_DEPTH_M: FactorRange = { low: 0.6, central: 1.0, high: 1.5 };

/** Illustrative ±25% perturbation around uncorrected NASA POWER rain, not a measured or probabilistic interval. */
export const VINEYARD_RAIN_SCENARIO_MULTIPLIERS = { low: 0.75, central: 1, high: 1.25 } as const;

/** TR-55 Table 2-2b: row crops, straight rows, good condition, hydrologic soil group C. */
export const VINEYARD_RUNOFF_CN_HSG_C = curveNumber("row-straight-good", "C");

export interface RootZone {
  /** Total available water in the root zone, mm: (θFC − θWP) × rooting depth. */
  tawMm: number;
  /** Fraction of TAW the crop can use before transpiration falls (FAO-56 Table 22). */
  p: number;
  /** Root-zone depletion at the start of the season, mm (0 = field capacity). */
  initialDepletionMm: number;
}

export type IrrigationPolicy = { kind: "none" } | { kind: "refill" } | { kind: "share-of-etc"; share: number };

export interface WaterBalanceDay {
  date: string;
  etcMm: number;
  etaMm: number;
  /** Water stress coefficient (FAO-56 eq. 84); 1 = unstressed. */
  ks: number;
  precipMm: number;
  runoffMm: number;
  irrigationMm: number;
  drainageMm: number;
  /** Root-zone depletion at the end of the day, mm. */
  depletionMm: number;
}

export interface WaterBalance {
  year: number;
  days: WaterBalanceDay[];
  tawMm: number;
  rawMm: number;
  etcMm: number;
  etaMm: number;
  precipMm: number;
  runoffMm: number;
  drainageMm: number;
  irrigationMm: number;
  /** Days with Ks below 1. */
  stressDays: number;
  /** First day with Ks below 1, or null. */
  firstStressDate: string | null;
}

export interface WaterBalanceOptions {
  crop?: CropCoefficients;
  /** TR-55 curve number for daily runoff; omit to let all rain infiltrate. */
  runoffCn?: number;
  /** Multiplier on daily rain, for an assumed rainfall scenario. */
  rainScale?: number;
}

/**
 * Daily single-layer root-zone water balance, FAO-56 chapter 8 (Allen et al.
 * 1998, eqs. 82–88), over the crop season:
 *
 *   Dr,i = Dr,i−1 − (P − RO)i − Ii + ETc,adj,i + DPi        (eq. 85)
 *   Ks   = (TAW − Dr) / ((1 − p) · TAW)  when Dr > RAW       (eq. 84)
 *   RAW  = p · TAW                                           (eq. 83)
 *
 * Rain beyond what the root zone can hold drains (DP), so early-season rain
 * does not offset late-season demand. Capillary rise is ignored, p is not
 * adjusted for ETc, and runoff uses the TR-55 curve number without antecedent
 * moisture adjustment. Irrigation is applied at the start of a day:
 *  - refill: when depletion reaches RAW, back to field capacity;
 *  - share-of-etc: when depletion reaches RAW, that share of the day's ETc.
 */
export function soilWaterBalance(
  weather: DailyWeather[],
  year: number,
  zone: RootZone,
  policy: IrrigationPolicy,
  options: WaterBalanceOptions = {}
): WaterBalance {
  const crop = options.crop ?? FAO56_WINE_GRAPES;
  const scale = options.rainScale ?? 1;
  const start = Date.parse(`${year}-${crop.start}T00:00:00Z`);
  const taw = zone.tawMm;
  const raw = zone.p * taw;
  const days: WaterBalanceDay[] = [];
  let dr = Math.min(taw, Math.max(0, zone.initialDepletionMm));
  const totals = { etc: 0, eta: 0, p: 0, ro: 0, dp: 0, irr: 0 };
  let stressDays = 0;
  let firstStressDate: string | null = null;
  for (const w of [...weather].sort((a, b) => a.date.localeCompare(b.date))) {
    const day = Math.round((Date.parse(`${w.date}T00:00:00Z`) - start) / 86400000);
    const kc = kcOnDay(day, crop);
    if (kc === null || !Number.isFinite(w.et0Mm) || !Number.isFinite(w.precipMm)) continue;
    const etc = kc * w.et0Mm;
    const p = Math.max(0, w.precipMm) * scale;
    const ro = options.runoffCn ? curveNumberRunoffMm(p, options.runoffCn) : 0;
    let irr = 0;
    if (dr >= raw - 1e-9) {
      if (policy.kind === "refill") irr = dr;
      else if (policy.kind === "share-of-etc") irr = policy.share * etc;
    }
    const drAfterIrr = Math.max(0, dr - irr);
    const ks = drAfterIrr > raw ? Math.max(0, (taw - drAfterIrr) / ((1 - zone.p) * taw)) : 1;
    const eta = Math.min(ks * etc, taw - drAfterIrr);
    let next = dr - irr - (p - ro) + eta;
    const dp = next < 0 ? -next : 0;
    next = Math.max(0, next);
    if (ks < 1) {
      stressDays += 1;
      firstStressDate ??= w.date;
    }
    totals.etc += etc;
    totals.eta += eta;
    totals.p += p;
    totals.ro += ro;
    totals.dp += dp;
    totals.irr += irr;
    days.push({ date: w.date, etcMm: etc, etaMm: eta, ks, precipMm: p, runoffMm: ro, irrigationMm: irr, drainageMm: dp, depletionMm: next });
    dr = next;
  }
  return {
    year,
    days,
    tawMm: taw,
    rawMm: raw,
    etcMm: totals.etc,
    etaMm: totals.eta,
    precipMm: totals.p,
    runoffMm: totals.ro,
    drainageMm: totals.dp,
    irrigationMm: totals.irr,
    stressDays,
    firstStressDate,
  };
}

export function policyFor(strategy: IrrigationStrategy["id"]): IrrigationPolicy {
  if (strategy === "full") return { kind: "refill" };
  if (strategy === "deficit") return { kind: "share-of-etc", share: DEFICIT_SHARE_OF_ETC };
  return { kind: "none" };
}

export interface WaterScenarioInputs {
  /** Plant-available water per metre of soil, mm/m. */
  tawPerMetreMm: FactorRange;
  rootDepthM: FactorRange;
  /** Assumed low and high rainfall multipliers; the central scenario uses their midpoint. */
  rainScale: { low: number; high: number };
  strategy: IrrigationStrategy["id"];
  p?: number;
  runoffCn?: number;
  crop?: CropCoefficients;
}

type Trio<T> = { wettest: T; central: T; driest: T };

/**
 * Three internally consistent scenarios that bracket the irrigation answer:
 * the wettest pairs the deepest, most retentive root zone, a full profile at
 * budbreak and the higher assumed rainfall; the driest pairs the shallowest
 * root zone, a profile 30 % depleted, and the lower assumed rainfall. These are
 * selected scenarios, not guaranteed bounds or a probability interval.
 */
export function waterScenarios(
  weather: DailyWeather[],
  year: number,
  inputs: WaterScenarioInputs
): Trio<WaterBalance> & { zones: Trio<RootZone>; rainScales: Trio<number>; rainfed: Trio<WaterBalance> } {
  const p = inputs.p ?? FAO56_WINE_GRAPE_DEPLETION_P;
  const zone = (taw: number, initialShare: number): RootZone => ({ tawMm: taw, p, initialDepletionMm: initialShare * taw });
  const zones: Trio<RootZone> = {
    wettest: zone(inputs.tawPerMetreMm.high * inputs.rootDepthM.high, 0),
    central: zone(inputs.tawPerMetreMm.central * inputs.rootDepthM.central, 0.15),
    driest: zone(inputs.tawPerMetreMm.low * inputs.rootDepthM.low, 0.3),
  };
  const rainScales: Trio<number> = {
    wettest: inputs.rainScale.high,
    central: (inputs.rainScale.low + inputs.rainScale.high) / 2,
    driest: inputs.rainScale.low,
  };
  const run = (k: keyof Trio<unknown>, policy: IrrigationPolicy) =>
    soilWaterBalance(weather, year, zones[k], policy, { crop: inputs.crop, runoffCn: inputs.runoffCn, rainScale: rainScales[k] });
  const policy = policyFor(inputs.strategy);
  const none: IrrigationPolicy = { kind: "none" };
  return {
    zones,
    rainScales,
    wettest: run("wettest", policy),
    central: run("central", policy),
    driest: run("driest", policy),
    rainfed: { wettest: run("wettest", none), central: run("central", none), driest: run("driest", none) },
  };
}

/**
 * Extraterrestrial radiation Ra, MJ m⁻² day⁻¹ (FAO-56 eqs. 21–25).
 */
export function extraterrestrialRadiation(latDeg: number, doy: number): number {
  const phi = (latDeg * Math.PI) / 180;
  const dr = 1 + 0.033 * Math.cos((2 * Math.PI * doy) / 365);
  const delta = 0.409 * Math.sin((2 * Math.PI * doy) / 365 - 1.39);
  const ws = Math.acos(Math.max(-1, Math.min(1, -Math.tan(phi) * Math.tan(delta))));
  return ((24 * 60) / Math.PI) * 0.082 * dr * (ws * Math.sin(phi) * Math.sin(delta) + Math.cos(phi) * Math.cos(delta) * Math.sin(ws));
}

/**
 * Reference evapotranspiration by Hargreaves (FAO-56 eq. 52), mm/day, the
 * method FAO-56 gives for when only air temperature is available. It is
 * less accurate than Penman–Monteith, especially where wind or humidity
 * depart from average conditions.
 */
export function hargreavesEt0(tmaxC: number, tminC: number, latDeg: number, doy: number): number {
  if (!Number.isFinite(tmaxC) || !Number.isFinite(tminC)) return NaN;
  const range = Math.max(0, tmaxC - tminC);
  const ra = extraterrestrialRadiation(latDeg, doy) * 0.408; // MJ → mm of evaporation
  return Math.max(0, 0.0023 * ((tmaxC + tminC) / 2 + 17.8) * Math.sqrt(range) * ra);
}

/** Standard-atmosphere lapse rate used to move reanalysis temperatures to the site elevation, °C per m. */
export const STANDARD_LAPSE_C_PER_M = 0.0065;
