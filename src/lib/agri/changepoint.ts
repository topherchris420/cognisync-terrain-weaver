/**
 * Conventional structural-change detectors for irregular, cloud-gapped
 * vegetation-index series, and a synthetic benchmark with known breaks.
 *
 * These are the baselines any newer detector (including Vers3Dynamics' DRR)
 * has to beat on the same series before it is offered to users. Nothing here
 * claims that either detector works on real vineyards; the synthetic
 * benchmark only measures behaviour where the truth is known by construction.
 *
 * Methods:
 *   Pettitt (1979) non-parametric single change-point test.
 *   Page (1954) two-sided tabular CUSUM on standardized seasonal residuals,
 *   with reference value k and decision interval h in robust-σ units.
 */

import { quantileSorted } from "./spectral";

/** Small, fast, seedable PRNG (mulberry32). Deterministic across platforms. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal deviate by Box–Muller. */
export function gaussian(rng: () => number): number {
  let u = 0;
  while (u === 0) u = rng();
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export interface DoubleLogistic {
  /** Dormant-season index value. */
  base: number;
  /** Peak minus base. */
  amplitude: number;
  /** Day of year of greening midpoint. */
  sos: number;
  /** Day of year of senescence midpoint. */
  eos: number;
  /** Greening and senescence rates, days. */
  riseDays: number;
  fallDays: number;
}

/** A vineyard-like seasonal NDVI shape: low winter floor, single summer canopy. */
export const VINEYARD_SHAPE: DoubleLogistic = { base: 0.25, amplitude: 0.4, sos: 135, eos: 285, riseDays: 10, fallDays: 12 };

export function doubleLogistic(doy: number, p: DoubleLogistic): number {
  const rise = 1 / (1 + Math.exp(-(doy - p.sos) / p.riseDays));
  const fall = 1 / (1 + Math.exp(-(doy - p.eos) / p.fallDays));
  return p.base + p.amplitude * (rise - fall);
}

export interface SeriesPoint {
  /** Days since the series start (day 0 = 1 January of the first year). */
  t: number;
  doy: number;
  year: number;
  value: number;
}

export interface SyntheticSpec {
  years: number;
  /** Nominal revisit, days (Sentinel-2 A+B ≈ 5). */
  revisitDays: number;
  /** Probability an acquisition is lost to cloud; higher in winter. */
  cloudLossSummer: number;
  cloudLossWinter: number;
  noiseSd: number;
  shape: DoubleLogistic;
  /** Year-to-year random shift of the seasonal amplitude (σ). */
  interannualSd: number;
  /** Optional abrupt, persistent change. */
  change?: { atDay: number; amplitudeDelta: number };
  seed: number;
}

export const DEFAULT_SYNTHETIC: Omit<SyntheticSpec, "seed"> = {
  years: 6,
  revisitDays: 5,
  cloudLossSummer: 0.25,
  cloudLossWinter: 0.6,
  noiseSd: 0.03,
  shape: VINEYARD_SHAPE,
  interannualSd: 0.03,
};

/** Generates an irregular, cloud-gapped series with an optional known break. */
export function syntheticSeries(spec: SyntheticSpec): SeriesPoint[] {
  const rng = mulberry32(spec.seed);
  const out: SeriesPoint[] = [];
  const yearShift: number[] = [];
  for (let y = 0; y < spec.years; y += 1) yearShift.push(gaussian(rng) * spec.interannualSd);
  const phase = Math.floor(rng() * spec.revisitDays);
  for (let t = phase; t < spec.years * 365; t += spec.revisitDays) {
    const year = Math.floor(t / 365);
    const doy = (t % 365) + 1;
    const summer = doy >= 105 && doy <= 300;
    if (rng() < (summer ? spec.cloudLossSummer : spec.cloudLossWinter)) continue;
    let amplitude = spec.shape.amplitude + yearShift[year];
    if (spec.change && t >= spec.change.atDay) amplitude += spec.change.amplitudeDelta;
    const clean = doubleLogistic(doy, { ...spec.shape, amplitude });
    out.push({ t, doy, year, value: clean + gaussian(rng) * spec.noiseSd });
  }
  return out;
}

/**
 * Seasonal residuals against a stable history: each observation minus the
 * median of history observations within ±halfWindow days of year, scaled by
 * the history's robust spread. The history period is the first
 * `historyYears` years; residuals are returned only for the monitoring period.
 */
export function seasonalResiduals(
  series: SeriesPoint[],
  historyYears: number,
  halfWindow = 16,
  months?: { fromDoy: number; toDoy: number }
): { t: number; z: number }[] {
  const history = series.filter((p) => p.year < historyYears);
  const residualFor = (p: SeriesPoint, pool: SeriesPoint[]) => {
    const near = pool
      .filter((h) => {
        const d = Math.abs(h.doy - p.doy);
        // Leave the whole year out, so a year's own offset is not part of its baseline.
        return Math.min(d, 365 - d) <= halfWindow && h.year !== p.year;
      })
      .map((h) => h.value)
      .sort((a, b) => a - b);
    if (near.length < 4) return null;
    return p.value - quantileSorted(near, 0.5);
  };
  const historyResiduals = history.map((p) => residualFor(p, history)).filter((r): r is number => r !== null);
  const sorted = [...historyResiduals].sort((a, b) => a - b);
  const centre = quantileSorted(sorted, 0.5);
  const mad = quantileSorted(
    sorted.map((r) => Math.abs(r - centre)).sort((a, b) => a - b),
    0.5
  );
  const sigma = Math.max(1e-6, 1.4826 * mad);
  const inSeason = (doy: number) => !months || (doy >= months.fromDoy && doy <= months.toDoy);
  const out: { t: number; z: number }[] = [];
  for (const p of series) {
    if (p.year < historyYears || !inSeason(p.doy)) continue;
    const r = residualFor(p, history);
    if (r !== null) out.push({ t: p.t, z: (r - centre) / sigma });
  }
  return out;
}

export interface PettittResult {
  /** Index of the last observation before the change. */
  index: number;
  k: number;
  /** Approximate two-sided significance (Pettitt 1979, eq. 2.4). */
  p: number;
}

/** Pettitt's test on a sequence. O(n²); fine for a few hundred points. */
export function pettitt(x: number[]): PettittResult | null {
  const n = x.length;
  if (n < 3) return null;
  let best = 0;
  let bestIndex = 0;
  // U_t = U_{t−1} + Σ_j sign(x_t − x_j)
  let u = 0;
  for (let t = 0; t < n - 1; t += 1) {
    let s = 0;
    for (let j = 0; j < n; j += 1) s += Math.sign(x[t] - x[j]);
    u += s;
    if (Math.abs(u) > best) {
      best = Math.abs(u);
      bestIndex = t;
    }
  }
  const p = Math.min(1, 2 * Math.exp((-6 * best * best) / (n ** 3 + n ** 2)));
  return { index: bestIndex, k: best, p };
}

export interface CusumAlarm {
  index: number;
  direction: "down" | "up";
}

/**
 * Two-sided tabular CUSUM on standardized residuals. k and h are in σ units
 * (k = 0.5, h = 4 gives an in-control average run length of about 170
 * samples for Gaussian iid data; real residuals are autocorrelated, so the
 * false-alarm rate must be measured, not assumed).
 */
export function cusum(z: number[], k = 0.5, h = 4): CusumAlarm | null {
  let hi = 0;
  let lo = 0;
  for (let i = 0; i < z.length; i += 1) {
    hi = Math.max(0, hi + z[i] - k);
    lo = Math.max(0, lo - z[i] - k);
    if (lo > h) return { index: i, direction: "down" };
    if (hi > h) return { index: i, direction: "up" };
  }
  return null;
}

/** Lower-side CUSUM path S⁻ (declines), in σ units. */
export function lowerCusumPath(z: number[], k = 0.5): number[] {
  const path: number[] = [];
  let lo = 0;
  for (const v of z) {
    lo = Math.max(0, lo - v - k);
    path.push(lo);
  }
  return path;
}

export interface BenchmarkOptions {
  /** Series with a break, and the same number without, per evaluation set. */
  series: number;
  seed: number;
  /** Independent stable series used only to set thresholds. */
  calibrationSeries: number;
  calibrationSeed: number;
  /** Thresholds are set so this share of calibration series alarm. */
  targetFalseAlarmRate: number;
  historyYears: number;
  changeAtDay: number;
  amplitudeDelta: number;
  cusumK: number;
  /** Day-of-year window in which residuals are monitored. */
  season: { fromDoy: number; toDoy: number };
  /** A Pettitt change point within this many days of the truth counts as located. */
  pettittToleranceDays: number;
  spec?: Partial<Omit<SyntheticSpec, "seed" | "change">>;
}

export const DEFAULT_BENCHMARK: BenchmarkOptions = {
  series: 200,
  seed: 20261211,
  calibrationSeries: 200,
  calibrationSeed: 7_000_001,
  targetFalseAlarmRate: 0.1,
  historyYears: 3,
  changeAtDay: 4 * 365 + 180,
  amplitudeDelta: -0.12,
  cusumK: 0.5,
  season: { fromDoy: 121, toDoy: 273 },
  pettittToleranceDays: 60,
};

export interface BenchmarkSummary {
  detector: "cusum" | "pettitt";
  /** Calibrated decision threshold: CUSUM h (σ) or Pettitt K. */
  threshold: number;
  breakSeries: number;
  stableSeries: number;
  /** Break series alarmed after the true change (CUSUM) or located within tolerance (Pettitt). */
  detectionRate: number;
  /** Stable series that alarmed at all (fresh seeds, not the calibration set). */
  falseAlarmRate: number;
  /** Break series that alarmed before the change (CUSUM) or at the wrong place (Pettitt). */
  misplacedRate: number;
  /** CUSUM only: median days from the change to the alarm. */
  medianDelayDays: number | null;
}

/** Pettitt K restricted to declines (mean after the split lower than before). */
function pettittDecline(z: number[]): PettittResult | null {
  const result = pettitt(z);
  if (!result) return null;
  const before = z.slice(0, result.index + 1);
  const after = z.slice(result.index + 1);
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
  return mean(after) < mean(before) ? result : { ...result, k: 0, p: 1 };
}

/**
 * Runs both detectors at a matched false-alarm rate: thresholds are set on
 * independent stable series, then detection and false alarms are counted on
 * fresh series with and without a known break. Comparing detectors at
 * different false-alarm rates would favour whichever alarms more.
 */
export function runChangeBenchmark(options: Partial<BenchmarkOptions> = {}): BenchmarkSummary[] {
  const o = { ...DEFAULT_BENCHMARK, ...options };
  const base = { ...DEFAULT_SYNTHETIC, ...o.spec };
  const residualsFor = (seed: number, withBreak: boolean) =>
    seasonalResiduals(
      syntheticSeries({ ...base, seed, change: withBreak ? { atDay: o.changeAtDay, amplitudeDelta: o.amplitudeDelta } : undefined }),
      o.historyYears,
      16,
      o.season
    );
  const upper = (xs: number[]) => quantileSorted([...xs].sort((a, b) => a - b), 1 - o.targetFalseAlarmRate);

  const calibration = Array.from({ length: o.calibrationSeries }, (_, i) => residualsFor(o.calibrationSeed + i, false));
  const h = upper(calibration.map((r) => Math.max(0, ...lowerCusumPath(r.map((x) => x.z), o.cusumK))));
  const kStar = upper(calibration.map((r) => pettittDecline(r.map((x) => x.z))?.k ?? 0));

  const tally = { cusum: { det: 0, fa: 0, mis: 0, delays: [] as number[] }, pettitt: { det: 0, fa: 0, mis: 0, delays: [] as number[] } };
  for (let i = 0; i < o.series; i += 1) {
    for (const withBreak of [true, false]) {
      const r = residualsFor(o.seed + i * 2 + (withBreak ? 0 : 1), withBreak);
      const z = r.map((x) => x.z);
      const alarmAt = lowerCusumPath(z, o.cusumK).findIndex((s) => s > h);
      const pet = pettittDecline(z);
      const petFires = pet !== null && pet.k > kStar;
      if (!withBreak) {
        if (alarmAt >= 0) tally.cusum.fa += 1;
        if (petFires) tally.pettitt.fa += 1;
        continue;
      }
      if (alarmAt >= 0) {
        const t = r[alarmAt].t;
        if (t >= o.changeAtDay) {
          tally.cusum.det += 1;
          tally.cusum.delays.push(t - o.changeAtDay);
        } else tally.cusum.mis += 1;
      }
      if (petFires) {
        if (Math.abs(r[pet.index].t - o.changeAtDay) <= o.pettittToleranceDays) tally.pettitt.det += 1;
        else tally.pettitt.mis += 1;
      }
    }
  }
  const median = (xs: number[]) => (xs.length ? quantileSorted([...xs].sort((a, b) => a - b), 0.5) : null);
  return (["cusum", "pettitt"] as const).map((detector) => ({
    detector,
    threshold: detector === "cusum" ? h : kStar,
    breakSeries: o.series,
    stableSeries: o.series,
    detectionRate: tally[detector].det / o.series,
    falseAlarmRate: tally[detector].fa / o.series,
    misplacedRate: tally[detector].mis / o.series,
    medianDelayDays: median(tally[detector].delays),
  }));
}
