/**
 * Seasonal context and explainable alerts for a field's index time series.
 *
 * An observation is compared with what the same field showed at the same
 * time of year in OTHER years (a leave-one-year-out climatology), so a
 * vineyard's normal summer peak and autumn decline are never mistaken for an
 * anomaly. An alert is a rule that fired on stated numbers; it is never a
 * diagnosis. The satellite cannot distinguish water stress from hedging,
 * mowing, hail, early harvest, disease or pests, and the alert says so.
 */

import { quantileSorted } from "./spectral";

export interface IndexObservation {
  /** UTC acquisition date, YYYY-MM-DD. */
  date: string;
  /** Field median of the index over clear pixels. */
  median: number;
  p10: number;
  p90: number;
  /** Share of the field's pixels that were clear (SCL 4 or 5). */
  clearFraction: number;
}

export function dayOfYear(date: string): number {
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw new RangeError(`Invalid date ${date}`);
  const start = Date.UTC(d.getUTCFullYear(), 0, 1);
  return Math.floor((d.getTime() - start) / 86400000) + 1;
}

export function yearOf(date: string): number {
  return Number(date.slice(0, 4));
}

/** Smallest separation in days between two days of year, across the new year. */
export function doyDistance(a: number, b: number): number {
  const d = Math.abs(a - b);
  return Math.min(d, 365 - d);
}

export interface Climatology {
  doy: number;
  /** Observations that contributed, from years other than the evaluated one. */
  n: number;
  years: number[];
  median: number;
  p10: number;
  p25: number;
  p75: number;
  p90: number;
  /** Robust spread: 1.4826 × median absolute deviation, floored. */
  robustSd: number;
}

export interface ClimatologyOptions {
  /** ± days around the target day of year. */
  halfWindowDays?: number;
  /** Observations below this clear share are not used. */
  minClearFraction?: number;
  /** Fewer reference observations than this → no climatology. */
  minObservations?: number;
  /** Fewer distinct reference years than this → no climatology. */
  minYears?: number;
  /** Floor on the robust spread so a very stable record cannot make tiny wiggles look extreme. */
  sdFloor?: number;
}

export const DEFAULT_CLIMATOLOGY: Required<ClimatologyOptions> = {
  halfWindowDays: 16,
  minClearFraction: 0.8,
  minObservations: 6,
  minYears: 3,
  sdFloor: 0.02,
};

/**
 * Climatology for one day of year from observations of every year except
 * `excludeYear` — so a dry year is never part of its own baseline.
 */
export function climatologyAt(
  observations: IndexObservation[],
  doy: number,
  excludeYear: number | null,
  options: ClimatologyOptions = {}
): Climatology | null {
  const o = { ...DEFAULT_CLIMATOLOGY, ...options };
  const values: number[] = [];
  const years = new Set<number>();
  for (const obs of observations) {
    const year = yearOf(obs.date);
    if (year === excludeYear) continue;
    if (!(obs.clearFraction >= o.minClearFraction) || !Number.isFinite(obs.median)) continue;
    if (doyDistance(dayOfYear(obs.date), doy) > o.halfWindowDays) continue;
    values.push(obs.median);
    years.add(year);
  }
  if (values.length < o.minObservations || years.size < o.minYears) return null;
  values.sort((a, b) => a - b);
  const median = quantileSorted(values, 0.5);
  const deviations = values.map((v) => Math.abs(v - median)).sort((a, b) => a - b);
  const robustSd = Math.max(o.sdFloor, 1.4826 * quantileSorted(deviations, 0.5));
  return {
    doy,
    n: values.length,
    years: [...years].sort((a, b) => a - b),
    median,
    p10: quantileSorted(values, 0.1),
    p25: quantileSorted(values, 0.25),
    p75: quantileSorted(values, 0.75),
    p90: quantileSorted(values, 0.9),
    robustSd,
  };
}

export interface Anomaly {
  date: string;
  value: number;
  clearFraction: number;
  climatology: Climatology | null;
  /** (value − median) / robust spread; null without a climatology. */
  z: number | null;
}

export function anomalies(observations: IndexObservation[], options: ClimatologyOptions = {}): Anomaly[] {
  return [...observations]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((obs) => {
      const climatology = climatologyAt(observations, dayOfYear(obs.date), yearOf(obs.date), options);
      return {
        date: obs.date,
        value: obs.median,
        clearFraction: obs.clearFraction,
        climatology,
        z: climatology ? (obs.median - climatology.median) / climatology.robustSd : null,
      };
    });
}

export type AlertRuleId = "canopy-below-range" | "moisture-below-range";

export interface AlertRule {
  id: AlertRuleId;
  index: "ndvi" | "ndmi";
  title: string;
  /** Inclusive months (1–12) in which the rule is evaluated. */
  months: [number, number];
  /** Robust z at or below which an observation counts. */
  zThreshold: number;
  /** Consecutive qualifying clear observations needed. */
  consecutive: number;
  /** Maximum gap between consecutive observations, days. */
  maxGapDays: number;
  possibleCauses: string[];
  cannotTell: string;
  suggestedAction: string;
}

/**
 * The vineyard rules. Evaluated May–September only: outside the canopy
 * season the field signal is dominated by inter-row cover, bare soil, snow
 * and pruning, and an anomaly says little about the vines.
 */
export const VINEYARD_ALERT_RULES: AlertRule[] = [
  {
    id: "canopy-below-range",
    index: "ndvi",
    title: "Canopy signal below this field’s usual range",
    months: [5, 9],
    zThreshold: -1.5,
    consecutive: 2,
    maxGapDays: 20,
    possibleCauses: [
      "water stress",
      "hedging, topping or leaf removal",
      "mowing or drying of the inter-row cover",
      "hail or storm damage",
      "earlier harvest or vine removal",
      "pests or disease",
    ],
    cannotTell:
      "Which of these happened. A 10 m pixel mixes vine rows with inter-row soil and grass, and the alert is not validated against field observations.",
    suggestedAction: "Walk the lowest-reading part of the field shown on the map and record what you see before deciding on any treatment.",
  },
  {
    id: "moisture-below-range",
    index: "ndmi",
    title: "Canopy moisture signal below this field’s usual range",
    months: [5, 9],
    zThreshold: -1.5,
    consecutive: 2,
    maxGapDays: 20,
    possibleCauses: ["drying inter-row cover crop", "developing vine water deficit", "canopy thinning after hedging or leaf removal"],
    cannotTell:
      "Vine water status. NDMI responds to all canopy water in the pixel; only a pressure chamber, sap-flow or soil-moisture measurement establishes vine water deficit.",
    suggestedAction:
      "Compare with recent rainfall and irrigation, and if you have them, soil-moisture or leaf water-potential readings, before changing irrigation.",
  },
];

export interface AlertEvidence {
  date: string;
  value: number;
  referenceMedian: number;
  referenceP10: number;
  z: number;
  clearFraction: number;
}

export interface FieldAlert {
  rule: AlertRuleId;
  index: "ndvi" | "ndmi";
  title: string;
  start: string;
  end: string;
  evidence: AlertEvidence[];
  referenceYears: number[];
  headline: string;
  possibleCauses: string[];
  cannotTell: string;
  suggestedAction: string;
  /** Never "high": no alert rule here has been validated against field outcomes. */
  confidence: "low" | "moderate";
  confidenceReasons: string[];
}

function monthOf(date: string): number {
  return Number(date.slice(5, 7));
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

const fmt = (v: number) => v.toFixed(2);
const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/**
 * Runs one rule over a series. Runs of qualifying observations are merged
 * into one alert; a clear observation back inside the range ends the run.
 * Cloudy observations (below the clear threshold) neither count nor break it.
 */
export function evaluateRule(observations: IndexObservation[], rule: AlertRule, options: ClimatologyOptions = {}): FieldAlert[] {
  const o = { ...DEFAULT_CLIMATOLOGY, ...options };
  const series = anomalies(observations, o).filter(
    (a) => a.clearFraction >= o.minClearFraction && monthOf(a.date) >= rule.months[0] && monthOf(a.date) <= rule.months[1]
  );
  const alerts: FieldAlert[] = [];
  let run: Anomaly[] = [];
  const flush = () => {
    if (run.length >= rule.consecutive) alerts.push(buildAlert(run, rule));
    run = [];
  };
  for (const a of series) {
    const qualifies = a.z !== null && a.climatology !== null && a.z <= rule.zThreshold && a.value < a.climatology.p10;
    if (!qualifies) {
      flush();
      continue;
    }
    if (run.length && (daysBetween(run[run.length - 1].date, a.date) > rule.maxGapDays || yearOf(run[0].date) !== yearOf(a.date))) flush();
    run.push(a);
  }
  flush();
  return alerts;
}

function buildAlert(run: Anomaly[], rule: AlertRule): FieldAlert {
  const evidence: AlertEvidence[] = run.map((a) => ({
    date: a.date,
    value: a.value,
    referenceMedian: a.climatology!.median,
    referenceP10: a.climatology!.p10,
    z: a.z!,
    clearFraction: a.clearFraction,
  }));
  const referenceYears = [...new Set(run.flatMap((a) => a.climatology!.years))].sort((x, y) => x - y);
  const reasons: string[] = [];
  const allVeryClear = run.every((a) => a.clearFraction >= 0.95);
  if (run.length >= 3) reasons.push(`${run.length} consecutive clear observations agree.`);
  else reasons.push(`Only ${run.length} consecutive observations; a third would make this less likely to be noise.`);
  if (!allVeryClear) reasons.push("Some observations had partly cloudy fields; residual haze lowers both indices.");
  if (referenceYears.length < 4) reasons.push(`The reference covers only ${referenceYears.length} other years.`);
  reasons.push("The rule has not been validated against field observations at this vineyard.");
  const confidence = run.length >= 3 && allVeryClear && referenceYears.length >= 4 ? "moderate" : "low";
  const first = evidence[0];
  const last = evidence[evidence.length - 1];
  const label = rule.index.toUpperCase();
  const headline =
    `Field-median ${label} was ${fmt(first.value)} on ${shortDate(first.date)}` +
    (run.length > 1 ? ` and ${fmt(last.value)} on ${shortDate(last.date)}` : "") +
    `, below the 10th percentile this field showed at the same time of year in ${referenceYears[0]}–${referenceYears[referenceYears.length - 1]} (other years only; usual value about ${fmt(first.referenceMedian)}).`;
  return {
    rule: rule.id,
    index: rule.index,
    title: rule.title,
    start: first.date,
    end: last.date,
    evidence,
    referenceYears,
    headline,
    possibleCauses: rule.possibleCauses,
    cannotTell: rule.cannotTell,
    suggestedAction: rule.suggestedAction,
    confidence,
    confidenceReasons: reasons,
  };
}

export function evaluateRules(
  series: Record<"ndvi" | "ndmi", IndexObservation[]>,
  rules: AlertRule[] = VINEYARD_ALERT_RULES,
  options: ClimatologyOptions = {}
): FieldAlert[] {
  return rules.flatMap((rule) => evaluateRule(series[rule.index], rule, options)).sort((a, b) => a.start.localeCompare(b.start));
}
