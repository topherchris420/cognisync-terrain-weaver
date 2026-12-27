import { IMPERVIOUS_CN } from "@/lib/agri/gi";
import { curveNumberRunoffMm, MM_PER_INCH } from "@/lib/agri/runoff";
import { CELLS, LIMITS, PRACTICE, type Cell, type Design, type Inputs } from "./design";
import type { Run } from "./route";

/**
 * Size for no overflow *at the treatment*, without depending on any release
 * during rain. F is footprint, A the fixed footprint + connected asphalt,
 * P the total rain, q the runoff depth delivered per unit of asphalt.
 *
 *   F × free depth >= P × F + q × (A − F)
 *
 * Converting asphalt to treatment also changes direct rain. Dividing today's
 * volume by storage depth alone would miss that extra inflow.
 */
export function sizeTreatment(d: Design, c: Cell, rainIn: number, areaFt2: number) {
  const footprint = d[`${c}Pct`];
  if (!footprint) return null;
  const connected = d[`${c}Runon`];
  const catchment = footprint + connected;
  const fraction = d.availablePct / 100;
  const effectiveIn = d[`${c}Depth`] * fraction;
  const q = ((curveNumberRunoffMm(rainIn * MM_PER_INCH, IMPERVIOUS_CN) / MM_PER_INCH) * d.capturePct) / 100;
  const requiredIn = rainIn + (q * connected) / footprint;
  const needFt3 = Math.max(0, (((requiredIn - effectiveIn) / 12) * footprint * areaFt2) / 100);
  const storageIn = requiredIn === 0 ? 0 : fraction === 0 ? null : Math.ceil((requiredIn / fraction) * 100) / 100;
  const targetDepth =
    storageIn !== null && storageIn <= LIMITS[`${c}Depth`][3] && storageIn > d[`${c}Depth`] && needFt3 > 1e-7
      ? ({ [`${c}Depth`]: String(storageIn) } as Partial<Inputs>)
      : null;
  const loadingMin = catchment / (1 + PRACTICE[c].maxLoadingRatio);
  const hydraulicMin = effectiveIn < rainIn - 1e-9 ? null : q > 0 ? (catchment * q) / (Math.max(0, effectiveIn - rainIn) + q) : 0;
  const goal = hydraulicMin === null ? null : Math.max(footprint, loadingMin, hydraulicMin);
  // Round the share up for the editable field, never past this catchment.
  const proposed = goal === null ? null : goal === footprint ? footprint : Math.min(catchment, Math.ceil(goal * 1000 - 1e-9) / 1000);
  const other = d[c === "garden" ? "pavingPct" : "gardenPct"];
  const fits = proposed !== null && proposed + other + d.poolPct <= 100 + 1e-9;
  const areaPatch: Partial<Inputs> | null =
    !fits || proposed === null || proposed - footprint < 1e-8
      ? null
      : {
          [`${c}Pct`]: String(Number(proposed.toFixed(8))),
          [`${c}Runon`]: String(Number((catchment - proposed).toFixed(8))),
        };
  return {
    id: c,
    storageIn,
    needFt3,
    targetDepth,
    areaPatch,
    fits,
    extraFt2: proposed === null ? null : ((proposed - footprint) * areaFt2) / 100,
    proposedPct: proposed,
    maxLoading: PRACTICE[c].maxLoadingRatio,
  };
}

export const sizeTreatments = (d: Design, rainIn: number, areaFt2: number) =>
  CELLS.map((c) => sizeTreatment(d, c, rainIn, areaFt2)).filter((s) => s !== null);

/** Recovery trial for full storage with no native-soil loss and no more rain.
 * Each underdrain has a constant rating. Check their combined capacity
 * before offering the trial, as both could be flowing simultaneously. */
export function sizeUnderdrains(run: Run) {
  const cells = run.cells
    .filter((c) => c.footprint > 0)
    .map((c) => {
      const hours = PRACTICE[c.id].drawdownHours;
      const rate = Math.ceil((c.capacity * 1000) / (hours * 3600)) / 1000;
      return { id: c.id, hours, rate, current: c.underdrainCfs };
    });
  if (!cells.length) return null;
  const combined = cells.reduce((sum, c) => sum + c.rate, 0);
  const fits = combined <= run.systemCfs + 1e-10;
  const patch: Partial<Inputs> | null =
    fits && cells.some((c) => c.current !== c.rate) ? Object.fromEntries(cells.map((c) => [c.id + "Drain", String(c.rate)])) : null;
  return { cells, combined, fits, patch };
}
