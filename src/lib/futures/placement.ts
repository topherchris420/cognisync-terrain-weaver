/**
 * Where a future's changes are drawn on the table.
 *
 * The model only knows shares ("60% of the curb"). The table has to put them
 * somewhere, so each street and roof has a fixed place in a shuffled order and
 * changes are handed out along it. Which ones are picked means nothing: they
 * are examples, and the page says so.
 */
import type { FuturePlan } from "./model";
import type { FuturesScene } from "./types";

export const INSIDE = 1;
export const OFFICE = 2;

interface Weighted {
  index: number;
  rank: number;
  weight: number;
}

/** Items in shuffled order until their weight reaches the share. Raising the share only ever adds. */
export function takeShare(items: Weighted[], pct: number, fromEnd = false): number[] {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  const target = (total * pct) / 100;
  const order = [...items].sort((a, b) => (fromEnd ? b.rank - a.rank : a.rank - b.rank));
  const taken: number[] = [];
  let sum = 0;
  for (const item of order) {
    if (sum + item.weight / 2 >= target) break;
    sum += item.weight;
    taken.push(item.index);
  }
  return taken;
}

/** Area of a flattened ring, in its own units squared. Positive when counter-clockwise. */
export function ringArea(ring: number[]): number {
  let sum = 0;
  for (let i = 0; i + 3 < ring.length; i += 2) sum += ring[i] * ring[i + 3] - ring[i + 2] * ring[i + 1];
  return sum / 2;
}

export function lineLength(line: number[]): number {
  let sum = 0;
  for (let i = 0; i + 3 < line.length; i += 2) sum += Math.hypot(line[i + 2] - line[i], line[i + 3] - line[i + 1]);
  return sum;
}

export interface Placement {
  /** Street indexes whose curb is planted, and whose curb is given to walking. */
  rain: number[];
  walk: number[];
  /** Building indexes. */
  planted: number[];
  white: number[];
  quiet: number[];
  /** Station indexes rebuilt in this future. */
  stations: number[];
}

export function placePlan(scene: FuturesScene, plan: FuturePlan): Placement {
  const curb: Weighted[] = [];
  scene.streets.forEach(([inside, , lanes, rank, line], index) => {
    if (inside && lanes > 0) curb.push({ index, rank, weight: lineLength(line) * lanes });
  });
  const roofs: Weighted[] = [];
  const offices: Weighted[] = [];
  scene.buildings.forEach(([flags, , heightM, rank, ring], index) => {
    if (!(flags & INSIDE)) return;
    const area = Math.abs(ringArea(ring));
    roofs.push({ index, rank, weight: area });
    if (flags & OFFICE) offices.push({ index, rank, weight: area * heightM });
  });
  // Two uses start from opposite ends of the order, so changing one does not move the other.
  const rain = takeShare(curb, plan.curbRainPct);
  const planted = takeShare(roofs, plan.roofGreenPct);
  const without = (taken: number[], others: number[]) => {
    const set = new Set(others);
    return taken.filter((i) => !set.has(i));
  };
  return {
    rain,
    walk: without(takeShare(curb, plan.curbWalkPct, true), rain),
    planted,
    white: without(takeShare(roofs, plan.roofWhitePct, true), planted),
    quiet: takeShare(offices, plan.retrofitPct),
    stations: scene.stations.flatMap(({ order }, index) => (order !== null && order <= plan.stations ? [index] : [])),
  };
}

/** Points every `spacing` along a line, starting half a space in, pushed sideways by `offset`. */
export function alongLine(line: number[], spacing: number, offset: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let next = spacing / 2;
  let walked = 0;
  for (let i = 0; i + 3 < line.length; i += 2) {
    const dx = line[i + 2] - line[i];
    const dy = line[i + 3] - line[i + 1];
    const length = Math.hypot(dx, dy);
    if (length === 0) continue;
    for (; next <= walked + length; next += spacing) {
      const t = (next - walked) / length;
      out.push([line[i] + dx * t - (dy / length) * offset, line[i + 1] + dy * t + (dx / length) * offset]);
    }
    walked += length;
  }
  return out;
}
