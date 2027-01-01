/**
 * The pattern bench. Exploratory: it looks for rhythm and order in time in
 * three public daily records and shows how easily chance makes the same
 * shape. Nothing found here is used by any future in the lab.
 */
import type { SourceNote } from "./types";
import { createRng, leadLag, mean, std, type LeadLagMethod } from "./drr";

export const MAX_LAG = 7;
export const SHUFFLES = 199;
export const PETALS = 6;
const BINS = 24;
/** Day 4 of a 3-day cycle is 1.333…, a hair under its bin; without this a third of the days land one bin early. */
const ROUNDING = 1e-9;
/** One in twenty: the false-alarm rate every test here uses. */
export const ALPHA = 0.05;

/** Remove the mean, a straight trend, and the yearly and half-yearly cycle by least squares. */
export function prepare(values: Float64Array): Float64Array {
  const n = values.length;
  const basis: Float64Array[] = [new Float64Array(n).fill(1), Float64Array.from({ length: n }, (_, t) => (2 * t) / (n - 1) - 1)];
  for (const k of [1, 2]) {
    const w = (2 * Math.PI * k) / 365.25;
    basis.push(Float64Array.from({ length: n }, (_, t) => Math.cos(w * t)), Float64Array.from({ length: n }, (_, t) => Math.sin(w * t)));
  }
  const out = Float64Array.from(values);
  const ortho: Float64Array[] = [];
  const project = (v: Float64Array, onto: Float64Array) => {
    let num = 0;
    let den = 0;
    for (let t = 0; t < n; t += 1) {
      num += v[t] * onto[t];
      den += onto[t] * onto[t];
    }
    const c = den > 0 ? num / den : 0;
    for (let t = 0; t < n; t += 1) v[t] -= c * onto[t];
  };
  for (const b of basis) {
    for (const o of ortho) project(b, o);
    ortho.push(b);
    project(out, b);
  }
  return out;
}

/** Counts and rain are lopsided; the log keeps one storm from deciding everything. */
export const logged = (values: ArrayLike<number>, scale = 1) => Float64Array.from({ length: values.length }, (_, t) => Math.log1p(values[t] * scale));

/** The conventional first look: plain correlation on the same day, which the lead–lag method never reports. */
export function sameDay(columns: Float64Array[], a: number, b: number): { r: number } {
  const [x, y] = [columns[a], columns[b]];
  const mx = mean(x);
  const my = mean(y);
  const d = std(x, mx) * std(y, my);
  let s = 0;
  for (let t = 0; t < x.length; t += 1) s += (x[t] - mx) * (y[t] - my);
  return { r: d > 0 ? s / x.length / d : 0 };
}

/* ------------------------------------------------------------------- fold */

export interface Folded {
  /** Share of the day-to-day variation explained by position in the cycle. */
  explained: number;
  /** Mean of each part of the cycle, all days together, in standard deviations. */
  cycle: number[];
  /** The same from six separate sets of days: petal k uses cycles k, k + 6, k + 12 … */
  petals: number[][];
  /** Average correlation between petals; near 1 when separate days tell the same story. */
  agreement: number;
}

/** Which cycle a day falls in, and how far through it (0 to 1). */
export function phaseOf(day: number, period: number): { whole: number; phase: number } {
  const turn = day / period;
  const whole = Math.floor(turn + ROUNDING);
  return { whole, phase: Math.max(0, turn - whole) };
}

export function fold(values: Float64Array, period: number, bins = BINS): Folded {
  const mu = mean(values);
  const sd = std(values, mu);
  const used = Math.max(3, Math.min(bins, Math.floor(period)));
  const empty = (): number[] => new Array<number>(used).fill(0);
  if (!(sd > 0)) return { explained: 0, cycle: empty(), petals: Array.from({ length: PETALS }, empty), agreement: 0 };
  const sum = empty();
  const count = empty();
  const pSum = Array.from({ length: PETALS }, empty);
  const pCount = Array.from({ length: PETALS }, empty);
  for (let t = 0; t < values.length; t += 1) {
    const { whole, phase } = phaseOf(t, period);
    const bin = Math.min(used - 1, Math.floor(phase * used + ROUNDING));
    const z = (values[t] - mu) / sd;
    sum[bin] += z;
    count[bin] += 1;
    pSum[whole % PETALS][bin] += z;
    pCount[whole % PETALS][bin] += 1;
  }
  let between = 0;
  for (let b = 0; b < used; b += 1) if (count[b]) between += (sum[b] * sum[b]) / count[b];
  const petals = pSum.map((row, k) => row.map((s, b) => (pCount[k][b] ? s / pCount[k][b] : 0)));
  const rows = petals.map((p) => Float64Array.from(p));
  let agreement = 0;
  let pairs = 0;
  for (let a = 0; a < PETALS; a += 1) {
    for (let b = a + 1; b < PETALS; b += 1) {
      agreement += sameDay(rows, a, b).r;
      pairs += 1;
    }
  }
  return { explained: between / values.length, cycle: sum.map((s, b) => (count[b] ? s / count[b] : 0)), petals, agreement: agreement / pairs };
}

/** Random records with the same memory from one day to the next as this one (first-order red noise). */
export function redNoise(values: Float64Array, runs: number, seed: number): Float64Array[] {
  const n = values.length;
  const mu = mean(values);
  let num = 0;
  let den = 0;
  for (let t = 1; t < n; t += 1) num += (values[t] - mu) * (values[t - 1] - mu);
  for (let t = 0; t < n; t += 1) den += (values[t] - mu) ** 2;
  const phi = den > 0 ? Math.max(0, Math.min(0.99, num / den)) : 0;
  const rng = createRng(seed);
  return Array.from({ length: runs }, () => {
    let last = rng.normal() / Math.sqrt(1 - phi * phi);
    return Float64Array.from({ length: n }, () => (last = phi * last + rng.normal()));
  });
}

/** What 95 of 100 random records with the same memory stay under at this period. */
export function noiseLineFrom(noise: Float64Array[], period: number): number {
  const scores = noise.map((run) => fold(run, period).explained).sort((a, b) => a - b);
  return scores[Math.min(scores.length - 1, Math.ceil((1 - ALPHA) * (scores.length + 1)) - 1)];
}

export function noiseLine(values: Float64Array, period: number, runs: number, seed: number): number {
  return noiseLineFrom(redNoise(values, runs, seed), period);
}

/** If nothing were there, how many of this many tries would still cross the line. */
export const expectedFalseAlarms = (tries: number) => tries * ALPHA;

/* --------------------------------------------------------------- controls */

export interface ControlResult {
  runs: number;
  days: number;
  plantedLag: number;
  /** Runs in which the planted order was found at the right delay, by method. */
  planted: Record<LeadLagMethod, number>;
  /** Runs in which any order at all was reported between unrelated records. */
  empty: Record<LeadLagMethod, number>;
}

export function leadLagControls({ runs, days, shuffles, seed }: { runs: number; days: number; shuffles: number; seed: number }): ControlResult {
  const plantedLag = 3;
  const out: ControlResult = { runs, days, plantedLag, planted: { lagged: 0, whitened: 0 }, empty: { lagged: 0, whitened: 0 } };
  for (let run = 0; run < runs; run += 1) {
    const rng = createRng(seed * 1000 + run);
    const memory = (phi: number, drive?: Float64Array) => {
      let last = 0;
      return Float64Array.from({ length: days }, (_, t) => (last = phi * last + rng.normal() + (drive && t >= plantedLag ? 0.3 * drive[t - plantedLag] : 0)));
    };
    const a = memory(0.5);
    const planted = [a, memory(0.5, a), memory(0.8)];
    const empty = [memory(0.5), memory(0.5), memory(0.8)];
    for (const method of ["lagged", "whitened"] as const) {
      const options = { method, maxLag: MAX_LAG, shuffles, seed: seed + run };
      const found = leadLag(planted, options);
      if (found.adjusted[1] <= ALPHA && found.lags[1] === plantedLag) out.planted[method] += 1;
      const none = leadLag(empty, options);
      if (none.adjusted.some((p, i) => i % 4 !== 0 && p <= ALPHA)) out.empty[method] += 1;
    }
  }
  return out;
}

/* ------------------------------------------------------- published results */

export type SeriesId = "complaints" | "rain" | "tide";
export const SERIES: Record<SeriesId, { label: string; short: string; unit: string }> = {
  complaints: { label: "Street flooding complaints in Manhattan", short: "Complaints", unit: "a day" },
  rain: { label: "Rain in Central Park", short: "Rain", unit: "inches a day" },
  tide: { label: "Highest tide at the Battery", short: "Tide", unit: "feet, NAVD88" },
};
export const SERIES_ORDER: SeriesId[] = ["complaints", "rain", "tide"];

export interface PatternsFile {
  schemaVersion: "futures-patterns/1";
  start: string;
  days: number;
  source: SourceNote;
  series: Record<SeriesId, number[]>;
  sameDay: Array<{ a: SeriesId; b: SeriesId; r: number }>;
  leadLag: Array<{ from: SeriesId; to: SeriesId; lagged: LeadLagCell; whitened: LeadLagCell }>;
  memoryDays: Record<SeriesId, number>;
  facts: DailyFacts;
  controls: ControlResult;
  settings: { maxLagDays: number; shuffles: number; alpha: number };
  hash: string;
}

/** Plain look-ups in the record, quoted in the evidence ledger. */
export interface DailyFacts {
  highestTide: { date: string; tideFt: number; rainIn: number; complaints: number };
  mostComplaints: { date: string; complaints: number };
  /** Among the days with the most complaints. */
  worst: { days: number; rainOverInch: number; tideOverFiveFt: number };
}

export function dailyFacts(start: string, series: Record<SeriesId, number[]>): DailyFacts {
  const date = (i: number) => new Date(Date.parse(`${start}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10);
  const top = (values: number[]) => values.reduce((best, v, i) => (v > values[best] ? i : best), 0);
  const t = top(series.tide);
  const c = top(series.complaints);
  const worst = series.complaints.map((n, i) => [n, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, 20).map(([, i]) => i);
  return {
    highestTide: { date: date(t), tideFt: series.tide[t], rainIn: series.rain[t], complaints: series.complaints[t] },
    mostComplaints: { date: date(c), complaints: series.complaints[c] },
    worst: { days: worst.length, rainOverInch: worst.filter((i) => series.rain[i] > 1).length, tideOverFiveFt: worst.filter((i) => series.tide[i] > 5).length },
  };
}

export interface LeadLagCell {
  strength: number;
  days: number;
  /** Chance of a pair this strong somewhere in the table, from shifted records. */
  chance: number;
}

/** The records as analysed: logged where lopsided, then without trend and season. */
export function analysisColumns(series: Record<SeriesId, number[]>): Float64Array[] {
  return [prepare(logged(series.complaints)), prepare(logged(series.rain, 25.4)), prepare(Float64Array.from(series.tide))];
}

/** What the plate folds: logged where lopsided, mean and trend untouched so the year can show. */
export function plateColumn(series: Record<SeriesId, number[]>, id: SeriesId): Float64Array {
  return id === "tide" ? Float64Array.from(series.tide) : logged(series[id], id === "rain" ? 25.4 : 1);
}

export function analyse(start: string, series: Record<SeriesId, number[]>): Pick<PatternsFile, "sameDay" | "leadLag" | "memoryDays" | "facts" | "controls" | "settings"> {
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  const columns = analysisColumns(series);
  const run = (method: LeadLagMethod) => leadLag(columns, { method, maxLag: MAX_LAG, shuffles: SHUFFLES, seed: 2027 });
  const lagged = run("lagged");
  const whitened = run("whitened");
  const k = SERIES_ORDER.length;
  const cell = (result: typeof lagged, i: number): LeadLagCell => ({ strength: r3(result.scores[i]), days: result.lags[i], chance: r3(result.adjusted[i]) });
  const pairs = SERIES_ORDER.flatMap((from, s) => SERIES_ORDER.flatMap((to, d) => (s === d ? [] : [{ from, to, lagged: cell(lagged, s * k + d), whitened: cell(whitened, s * k + d) }])));
  return {
    sameDay: [[0, 1], [0, 2], [1, 2]].map(([a, b]) => ({ a: SERIES_ORDER[a], b: SERIES_ORDER[b], r: r3(sameDay(columns, a, b).r) })),
    leadLag: pairs,
    memoryDays: Object.fromEntries(SERIES_ORDER.map((id, i) => [id, whitened.orders[i]])) as Record<SeriesId, number>,
    facts: dailyFacts(start, series),
    controls: leadLagControls({ runs: 20, days: 1500, shuffles: 99, seed: 7 }),
    settings: { maxLagDays: MAX_LAG, shuffles: SHUFFLES, alpha: ALPHA },
  };
}
