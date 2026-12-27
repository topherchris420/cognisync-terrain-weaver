/**
 * One-minute continuity balance, in ft, ft³ and seconds. Each treatment receives
 * its own rain plus an exclusive share of asphalt runoff. Occupied storage is
 * initial water, never new capture. All excess goes to one low point. The
 * outlet and underdrains share a finite downstream capacity.
 */
import { IMPERVIOUS_CN } from "@/lib/agri/gi";
import { curveNumberRunoffMm, MM_PER_INCH } from "@/lib/agri/runoff";
import { CELLS, validateDesign, type Cell, type Design } from "./design";
import { lowPoint } from "./pool";

const STEP = 60;
const RECOVERY = 72 * 60;
const EPS = 1e-8;
export const NO_CREDIT = { garden: 0, paving: 0 } as const;
export type Rates = Record<Cell, number>;

/** Full circular pipe, uniform gravity flow, Manning's equation in US customary units. */
export function pipeCapacityCfs(diameterIn: number, slopePct: number, roughness: number) {
  const diameter = diameterIn / 12;
  const section = (Math.PI * diameter ** 2) / 4;
  return (1.486 / roughness) * section * (diameter / 4) ** (2 / 3) * Math.sqrt(slopePct / 100);
}

function cellState(d: Design, area: number, rates: Rates, id: Cell) {
  const footprint = (area * d[`${id}Pct`]) / 100;
  const connected = (area * d[`${id}Runon`]) / 100;
  const capacity = (footprint * d[`${id}Depth`]) / 12;
  const initial = capacity * (1 - d.availablePct / 100);
  return {
    id,
    footprint,
    connected,
    capacity,
    initial,
    stored: initial,
    infiltrationCfs: (footprint * rates[id]) / 12 / 3600,
    underdrainCfs: d[`${id}Drain`],
    inflow: 0,
    infiltrated: 0,
    released: 0,
    overflow: 0,
    peakStored: initial,
    endOfRain: 0,
    emptyAfterMin: null as number | null,
    firstOverflowMin: null as number | null,
  };
}

export interface Sample {
  minute: number;
  rainIn: number;
  inflowCfs: number;
  pipeCfs: number;
  spillCfs: number;
  depthIn: number;
  storedFt3: number;
}

export function route(d: Design, area: number, rain: number[], rates: Rates = NO_CREDIT) {
  const problems = Object.values(validateDesign(d, area));
  if (problems.length) throw new RangeError(problems.join(" "));
  if (
    !rain.length ||
    rain.length > 1440 ||
    !Array.from(rain).every((n) => Number.isFinite(n) && n >= 0) ||
    rain.reduce((s, n) => s + n, 0) > 25 + EPS
  )
    throw new RangeError("Invalid rain series.");
  if (!CELLS.every((c) => Number.isFinite(rates[c]) && rates[c] >= 0 && rates[c] <= 5)) throw new RangeError("Invalid infiltration credit.");

  const pipeCfs = pipeCapacityCfs(d.diameterIn, d.slopePct, d.roughness);
  const systemCfs = Math.min(d.outfallCfs, pipeCfs);
  const inletCfs = d.inletCfs * (1 - d.blockedPct / 100);
  const basin = lowPoint(d, area);
  const { fullArea: poolArea, crest: crestVolume, threshold } = basin;
  const cells = CELLS.map((c) => cellState(d, area, rates, c));
  const [g, p] = cells;
  const untreated = Math.max(0, area - g.footprint - p.footprint - g.connected - p.connected);
  const initial = g.initial + p.initial + basin.initial;
  const series: Sample[] = [{ minute: 0, rainIn: 0, inflowCfs: 0, pipeCfs: 0, spillCfs: 0, depthIn: d.standingIn, storedFt3: g.initial + p.initial }];
  let rainIn = 0,
    asphaltRunoff = 0,
    bypass = 0,
    pool = basin.initial,
    pondInflow = 0,
    out = 0,
    spill = 0;
  let unbounded = pool,
    maxUnbounded = pool,
    peakSurfaceCfs = 0,
    peakDemandCfs = 0,
    peakOutCfs = 0,
    peakSpillCfs = 0;
  let peakDepthIn = d.standingIn,
    peakMin = 0,
    aboveMin = 0;
  let firstPondMin: number | null = d.standingIn > 0 ? 0 : null;
  let firstAlertMin: number | null = d.standingIn >= d.alertIn ? 0 : null;
  let firstSpillMin: number | null = null;
  let lastPondMin: number | null = firstPondMin;

  for (let minute = 1; minute <= rain.length + RECOVERY; minute++) {
    const stepIn = rain[minute - 1] ?? 0;
    rainIn += stepIn;
    // Difference cumulative event runoff. Reapplying initial abstraction every
    // minute would lose nearly all of the flow from a moderate storm.
    const cumulative = curveNumberRunoffMm(rainIn * MM_PER_INCH, IMPERVIOUS_CN) / MM_PER_INCH / 12;
    const runoffFt = cumulative - asphaltRunoff;
    asphaltRunoff = cumulative;
    const past = (untreated + (g.connected + p.connected) * (1 - d.capturePct / 100)) * runoffFt;
    bypass += past;
    let incoming = past;
    let drainDemand = 0;
    for (const c of cells) {
      const inflow = (c.footprint * stepIn) / 12 + (c.connected * runoffFt * d.capturePct) / 100;
      c.inflow += inflow;
      c.stored += inflow;
      const infiltrated = Math.min(c.stored, c.infiltrationCfs * STEP);
      c.stored -= infiltrated;
      c.infiltrated += infiltrated;
      drainDemand += Math.min(c.stored, c.underdrainCfs * STEP);
    }
    // Underdrains have first call on the common pipe. Share any shortfall
    // pro rata so that the result is independent of iteration order.
    const drainFlow = Math.min(drainDemand, systemCfs * STEP);
    for (const c of cells) {
      const release = drainDemand ? Math.min(c.stored, c.underdrainCfs * STEP) * (drainFlow / drainDemand) : 0;
      c.released += release;
      c.stored -= release;
      const overflow = Math.max(0, c.stored - c.capacity);
      c.stored = Math.min(c.stored, c.capacity);
      c.overflow += overflow;
      if (overflow > EPS) c.firstOverflowMin ??= minute;
      c.peakStored = Math.max(c.peakStored, c.stored);
      if (minute === rain.length) c.endOfRain = c.stored;
      if (minute >= rain.length && c.stored < EPS) c.emptyAfterMin ??= minute - rain.length;
      incoming += overflow;
    }
    const surfaceCapacity = Math.min(inletCfs * STEP, Math.max(0, systemCfs * STEP - drainFlow));
    const surfaceFlow = Math.min(pool + incoming, surfaceCapacity);
    const discharge = surfaceFlow + drainFlow;
    pool += incoming - surfaceFlow;
    pool = Math.max(0, pool);
    pondInflow += incoming;
    out += discharge;
    const over = Math.max(0, pool - crestVolume);
    pool = Math.min(pool, crestVolume);
    spill += over;
    // A second reservoir with no spillway gives the detention deficit. Peak
    // storage need is not the same as the sum of all overtopping volumes.
    unbounded = Math.max(0, unbounded + incoming - surfaceCapacity);
    maxUnbounded = Math.max(maxUnbounded, unbounded);
    peakSurfaceCfs = Math.max(peakSurfaceCfs, incoming / STEP);
    peakDemandCfs = Math.max(peakDemandCfs, (incoming + drainDemand) / STEP);
    peakOutCfs = Math.max(peakOutCfs, discharge / STEP);
    peakSpillCfs = Math.max(peakSpillCfs, over / STEP);
    const depthIn = basin.depthAt(pool);
    if (depthIn > peakDepthIn + EPS) {
      peakDepthIn = depthIn;
      peakMin = minute;
    }
    if (pool > EPS) {
      firstPondMin ??= minute;
      lastPondMin = minute;
    }
    if (depthIn + EPS >= d.alertIn) {
      firstAlertMin ??= minute;
      aboveMin++;
    }
    if (over > EPS) firstSpillMin ??= minute;
    series.push({
      minute,
      rainIn,
      inflowCfs: incoming / STEP,
      pipeCfs: discharge / STEP,
      spillCfs: over / STEP,
      depthIn,
      storedFt3: g.stored + p.stored,
    });
    if (minute >= rain.length && pool < EPS && g.stored + p.stored < EPS) break;
  }

  const inflow = g.inflow + p.inflow + bypass;
  const infiltrated = g.infiltrated + p.infiltrated;
  const remaining = pool + g.stored + p.stored;
  const residual = initial + inflow - out - spill - infiltrated - remaining;
  if (!Number.isFinite(residual) || Math.abs(residual) > 1e-7 * Math.max(initial + inflow, 1)) throw new Error("The water balance did not close.");
  const requiredInletCfs = peakSurfaceCfs === 0 ? 0 : d.blockedPct === 100 ? null : peakSurfaceCfs / (1 - d.blockedPct / 100);
  const sizes = [4, 6, 8, 10, 12, 15, 18, 21, 24, 27, 30, 36, 42, 48, 54, 60, 66, 72, 84, 96, 108, 120];
  const pipeSizeIn = peakDemandCfs === 0 ? 0 : (sizes.find((n) => pipeCapacityCfs(n, d.slopePct, d.roughness) >= peakDemandCfs) ?? null);
  return {
    pipeCfs,
    inletCfs,
    systemCfs,
    poolArea,
    crestVolume,
    threshold,
    initialPool: basin.initial,
    untreated,
    cells,
    series,
    rainIn,
    durationMin: rain.length,
    initial,
    inflow,
    bypass,
    pondInflow,
    out,
    spill,
    infiltrated,
    remaining,
    pool,
    residual,
    peakDepthIn,
    peakMin,
    firstPondMin,
    firstAlertMin,
    aboveMin,
    firstSpillMin,
    stillAbove: basin.depthAt(pool) + EPS >= d.alertIn,
    clearMin: lastPondMin !== null && pool < EPS ? lastPondMin + 1 : null,
    peakDemandCfs,
    peakSurfaceCfs,
    peakSpillCfs,
    peakOutCfs,
    requiredInletCfs,
    pipeSizeIn,
    extraDetentionFt3: Math.max(0, maxUnbounded - threshold),
    extraToContainFt3: Math.max(0, maxUnbounded - crestVolume),
  };
}
export type Run = ReturnType<typeof route>;

/** Same storm, pool, inlet and pipe for all comparisons. No stacked retrofit benefits. */
export function compare(d: Design, area: number, rain: number[], rates: Rates) {
  const proposal = route(d, area, rain, rates);
  const asphalt = route({ ...d, gardenPct: 0, gardenRunon: 0, gardenDrain: 0, pavingPct: 0, pavingRunon: 0, pavingDrain: 0 }, area, rain);
  const stress = [
    { name: "Half the free storage", run: route({ ...d, availablePct: d.availablePct / 2 }, area, rain, rates) },
    { name: "Closed outfall", run: route({ ...d, outfallCfs: 0 }, area, rain, rates) },
    {
      name: "25% more rain",
      run: route(
        d,
        area,
        rain.map((x) => x * 1.25),
        rates
      ),
    },
    { name: "No infiltration", run: route(d, area, rain) },
  ];
  return { proposal, asphalt, stress };
}
export type Comparison = ReturnType<typeof compare>;
