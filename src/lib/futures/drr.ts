/**
 * Lead–lag operators from Dynamic Resonance Rooting, ported to TypeScript from
 * its browser engine (assets/web-demo/drr-engine.js at 6b3e728). Scores, lags,
 * filters and surrogate draws are checked against that engine in drr.test.ts.
 *
 * Copyright (c) 2025 ciao_chris. MIT License:
 * https://github.com/topherchris420/dynamic-resonance-rooting/blob/main/LICENSE
 *
 * Left out on purpose: the composite "depth" score, because the project's own
 * DRR_LIMITATIONS.md says it is not a test and plain autocorrelated noise
 * scores high on it.
 */
const EPS = 2.220446049250313e-16;
const TINY = 2.2250738585072014e-308;
const RELATIVE_VARIANCE_FLOOR = 1e-12;

export interface Rng {
  next: () => number;
  int: (n: number) => number;
  normal: () => number;
}

/** Seeded generator (mulberry32), so a result can be reproduced. */
export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let spare: number | null = null;
  const normal = () => {
    if (spare !== null) {
      const v = spare;
      spare = null;
      return v;
    }
    let u = 0;
    while (u === 0) u = next();
    const r = Math.sqrt(-2 * Math.log(u));
    const theta = 2 * Math.PI * next();
    spare = r * Math.sin(theta);
    return r * Math.cos(theta);
  };
  return { next, int: (n) => Math.floor(next() * n), normal };
}

export function mean(a: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < a.length; i += 1) s += a[i];
  return s / a.length;
}

export function std(a: ArrayLike<number>, mu = mean(a)): number {
  let s = 0;
  for (let i = 0; i < a.length; i += 1) s += (a[i] - mu) * (a[i] - mu);
  return Math.sqrt(s / a.length);
}

const centered = (a: Float64Array): Float64Array => {
  const mu = mean(a);
  return a.map((v) => v - mu);
};

const dot = (a: Float64Array, b: Float64Array): number => {
  let s = 0;
  for (let i = 0; i < a.length; i += 1) s += a[i] * b[i];
  return s;
};

const isFlat = (x: Float64Array) => x.every((value) => value === x[0]);

export interface LagScores {
  /** Row = leading record, column = following record. */
  scores: Float64Array;
  lags: Int32Array;
}

/** Largest absolute correlation over lags 1…maxLag for every ordered pair. */
export function laggedCorrelationScores(columns: Float64Array[], maxLag: number): LagScores {
  const k = columns.length;
  const n = columns[0].length;
  const scores = new Float64Array(k * k);
  const lags = new Int32Array(k * k).fill(1);
  for (let i = 0; i < k; i += 1) lags[i * k + i] = 0;
  const zx = columns.map(() => new Float64Array(n));
  const zy = columns.map(() => new Float64Array(n));
  const sx = new Float64Array(k);
  const sy = new Float64Array(k);
  for (let lag = 1; lag <= maxLag; lag += 1) {
    const pairs = n - lag;
    if (pairs < 2) break;
    for (let v = 0; v < k; v += 1) {
      const x = columns[v].subarray(0, pairs);
      const y = columns[v].subarray(lag);
      const mx = mean(x);
      const my = mean(y);
      sx[v] = isFlat(x) ? 0 : std(x, mx);
      sy[v] = isFlat(y) ? 0 : std(y, my);
      const dx = sx[v] > EPS ? sx[v] : 1;
      const dy = sy[v] > EPS ? sy[v] : 1;
      for (let t = 0; t < pairs; t += 1) {
        zx[v][t] = (x[t] - mx) / dx;
        zy[v][t] = (y[t] - my) / dy;
      }
    }
    for (let s = 0; s < k; s += 1) {
      for (let d = 0; d < k; d += 1) {
        if (s === d || sx[s] <= EPS || sy[d] <= EPS) continue;
        let acc = 0;
        const a = zx[s];
        const b = zy[d];
        for (let t = 0; t < pairs; t += 1) acc += a[t] * b[t];
        const corr = Math.abs(acc) / pairs;
        if (corr > scores[s * k + d]) {
          scores[s * k + d] = corr;
          lags[s * k + d] = lag;
        }
      }
    }
  }
  return { scores, lags };
}

/** Uniform draw over shifts whose pairwise circular distances are at least `separation`. */
export function circularShiftOffsets(n: number, k: number, separation: number, rng: Rng): number[] {
  const slack = n - k * separation;
  const pool = slack + k - 1;
  const chosen = new Set<number>();
  while (chosen.size < k - 1) chosen.add(rng.int(pool));
  const edges = [-1, ...[...chosen].sort((a, b) => a - b), pool];
  const offsets = new Array<number>(k).fill(0);
  const order = Array.from({ length: k - 1 }, (_, i) => i + 1);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = rng.int(i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  let position = 0;
  for (let g = 0; g < k - 1; g += 1) {
    position += separation + (edges[g + 1] - edges[g] - 1);
    offsets[order[g]] = position;
  }
  return offsets;
}

export function roll(col: Float64Array, shift: number): Float64Array {
  const n = col.length;
  const out = new Float64Array(n);
  for (let t = 0; t < n; t += 1) out[(t + shift) % n] = col[t];
  return out;
}

export function defaultWhiteningOrder(n: number): number {
  return Math.max(1, Math.min(Math.floor(10 * Math.log10(n)), Math.floor((n - 1) / 4)));
}

function burgAr(series: Float64Array, maxOrder: number) {
  const x = centered(series);
  let forward = x.slice(1);
  let backward = x.slice(0, x.length - 1);
  let a = Float64Array.of(1);
  let variance = dot(x, x) / x.length;
  const filters = [a];
  const variances = [variance];
  for (let p = 0; p < maxOrder; p += 1) {
    const denominator = dot(forward, forward) + dot(backward, backward);
    const k = Math.min(1, Math.max(-1, denominator <= 0 ? 0 : (-2 * dot(forward, backward)) / denominator));
    const size = a.length;
    const next = new Float64Array(size + 1);
    for (let i = 0; i <= size; i += 1) next[i] = (i < size ? a[i] : 0) + k * (size - i < size ? a[size - i] : 0);
    a = next;
    variance *= 1 - k * k;
    const m = Math.max(0, forward.length - 1);
    const f = new Float64Array(m);
    const b = new Float64Array(m);
    for (let t = 0; t < m; t += 1) {
      f[t] = forward[t + 1] + k * backward[t + 1];
      b[t] = backward[t] + k * forward[t];
    }
    forward = f;
    backward = b;
    filters.push(a);
    variances.push(variance);
  }
  return { filters, variances };
}

/** Autoregressive filter whose order minimises AIC; ties go to the shorter one. */
export function selectWhiteningFilter(series: Float64Array, maxOrder: number): Float64Array {
  const { filters, variances } = burgAr(series, maxOrder);
  const floor = Math.max(variances[0] * RELATIVE_VARIANCE_FLOOR, TINY);
  let best = 0;
  let bestScore = Infinity;
  for (let p = 0; p < variances.length; p += 1) {
    const score = series.length * Math.log(Math.max(variances[p], floor)) + 2 * p;
    if (score < bestScore) {
      best = p;
      bestScore = score;
    }
  }
  return filters[best];
}

/** blocks[j][i] is record i with record j's own memory filtered out. */
export function whiten(columns: Float64Array[]): { blocks: Float64Array[][]; orders: number[]; rowsUsed: number } {
  const n = columns[0].length;
  const cols = columns.map(centered);
  const filters = cols.map((c) => selectWhiteningFilter(c, defaultWhiteningOrder(n)));
  const orders = filters.map((a) => a.length - 1);
  const first = Math.max(...orders);
  const rowsUsed = n - first;
  const blocks = filters.map((a) =>
    cols.map((x) => {
      const out = new Float64Array(rowsUsed);
      for (let lag = 0; lag < a.length; lag += 1) for (let t = 0; t < rowsUsed; t += 1) out[t] += a[lag] * x[first + t - lag];
      return out;
    }),
  );
  return { blocks, orders, rowsUsed };
}

export type LeadLagMethod = "lagged" | "whitened";

export interface LeadLag extends LagScores {
  method: LeadLagMethod;
  /** Share of shifted records whose strongest pair anywhere matched or beat this one. */
  adjusted: Float64Array;
  orders: number[];
}

function whitenedScores(blocks: Float64Array[][], maxLag: number): LagScores {
  const k = blocks.length;
  const scores = new Float64Array(k * k);
  const lags = new Int32Array(k * k);
  for (let d = 0; d < k; d += 1) {
    const block = laggedCorrelationScores(blocks[d], maxLag);
    for (let s = 0; s < k; s += 1) {
      scores[s * k + d] = block.scores[s * k + d];
      lags[s * k + d] = block.lags[s * k + d];
    }
  }
  return { scores, lags };
}

/**
 * Does one record lead another? Scores every ordered pair, then asks how
 * often the same records slid past each other by random amounts do as well,
 * taking the best pair of each shuffle so that looking at many pairs is paid for.
 */
export function leadLag(columns: Float64Array[], options: { method: LeadLagMethod; maxLag: number; shuffles: number; seed: number }): LeadLag {
  const { method, maxLag, shuffles, seed } = options;
  const k = columns.length;
  const filtered = method === "whitened" ? whiten(columns) : null;
  const n = filtered ? filtered.rowsUsed : columns[0].length;
  const score = (offsets: number[] | null): LagScores => {
    const shift = (c: Float64Array, v: number) => (offsets ? roll(c, offsets[v]) : c);
    return filtered ? whitenedScores(filtered.blocks.map((block) => block.map(shift)), maxLag) : laggedCorrelationScores(columns.map(shift), maxLag);
  };
  const { scores, lags } = score(null);
  const separation = maxLag + 1;
  if (n < k * separation) throw new Error("The records are too short for this many lags.");
  const rng = createRng(seed);
  const exceed = new Float64Array(k * k);
  for (let b = 0; b < shuffles; b += 1) {
    const surrogate = score(circularShiftOffsets(n, k, separation, rng)).scores;
    let familyMax = -Infinity;
    for (let i = 0; i < k * k; i += 1) if (i % (k + 1) !== 0) familyMax = Math.max(familyMax, surrogate[i]);
    for (let i = 0; i < k * k; i += 1) if (familyMax >= scores[i]) exceed[i] += 1;
  }
  return { method, scores, lags, adjusted: exceed.map((e, i) => (i % (k + 1) === 0 ? 1 : (e + 1) / (shuffles + 1))), orders: filtered?.orders ?? [] };
}
